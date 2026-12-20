(() => {
    "use strict";

    const byId = (id) => document.getElementById(id);
    const query = new URLSearchParams(location.search);
    const search = byId("destination-search");
    if (search) {
        const cards = [...document.querySelectorAll("[data-destination]")];
        search.value = query.get("q") ?? "";
        const filter = () => {
            const value = search.value.trim().toLowerCase();
            cards.forEach((card) => {
                const title = card.dataset.destination.toLowerCase();
                card.hidden = !title.includes(value) && !(title === "united arab emirates" && value === "uae");
            });
            byId("destination-empty").hidden = cards.some((card) => !card.hidden);
        };
        search.addEventListener("input", filter);
        filter();
    }

    const contact = byId("contact-form");
    contact?.addEventListener("submit", (event) => {
        event.preventDefault();
        const data = new FormData(contact);
        const message = data.get("message").trim();
        const name = data.get("name").trim();
        if (!name || !message) {
            contact.querySelector(".form-status").textContent = "Enter your name and message first.";
            return;
        }
        const url = new URL(document.querySelector("#hotline a.button").href);
        url.searchParams.set("text", `Hello Fusion Travels, I’m ${name}.\n\n${message}`);
        location.href = url.href;
    });

    const planner = byId("planner");
    if (!planner) return;

    const assistant = byId("travel-assistant");
    const messages = byId("messages");
    const chatForm = byId("chat-form");
    const chatInput = byId("chat-message");
    const chatStatus = byId("chat-status");
    const mode = byId("assistant-mode");
    const profileStatus = byId("planner-status");
    const research = byId("research");
    const exportButton = byId("export-plan");
    const share = byId("share-trip");
    const hotline = share.href;
    const draftKey = "fusion-travels-draft-v1";
    const conversation = [];
    const labels = {
        origin: "Leaving from", destination: "Destination or route", departure: "Departure date",
        returnDate: "Return date", days: "Days", travelers: "Travelers",
        budget: "Budget", service: "Planning help", interests: "Interests and needs"
    };

    let busy = false;
    let aiReady = false;
    let latest = "";
    let fromApi = false;

    const field = (name) => planner.elements.namedItem(name);
    const readTrip = () => {
        const data = Object.fromEntries(new FormData(planner));
        return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, value.trim()]));
    };

    try {
        const saved = JSON.parse(localStorage.getItem(draftKey));
        if (saved) {
            for (const name of Object.keys(labels)) {
                if (typeof saved[name] === "string") field(name).value = saved[name];
            }
            profileStatus.textContent = "Saved draft restored.";
        }
    } catch {
        profileStatus.textContent = "This browser could not load a trip draft.";
    }

    if (query.get("destination")) field("destination").value = query.get("destination").slice(0, 160);
    const service = query.get("service");
    if ([...field("service").options].some((option) => option.value === service)) field("service").value = service;

    const formatBrief = (trip) => Object.entries(labels)
        .filter(([name]) => trip[name])
        .map(([name, label]) => label + ": " + trip[name])
        .join("\n");

    function updateTrip() {
        field("returnDate").min = field("departure").value;
        const trip = readTrip();
        const url = new URL(hotline);
        if (trip.destination) url.searchParams.set("text", "Hello Fusion Travels, I’d like help with this trip.\n\n" + formatBrief(trip));
        share.href = url.href;
    }
    planner.addEventListener("input", updateTrip);
    updateTrip();

    byId("save-trip").addEventListener("click", () => {
        try {
            localStorage.setItem(draftKey, JSON.stringify(readTrip()));
            profileStatus.textContent = "Trip draft saved on this browser.";
        } catch {
            profileStatus.textContent = "This browser could not save the draft.";
        }
    });

    function addBubble(role, parts) {
        const bubble = document.createElement("div");
        bubble.className = "message " + role;
        for (const part of parts) {
            if (bubble.hasChildNodes()) bubble.append("\n\n");
            const characters = Array.from(part.text);
            const citations = [...part.citations].sort((a, b) => a.end_index - b.end_index);
            let cursor = 0;
            let number = 0;
            for (const citation of citations) {
                let url;
                try {
                    url = new URL(citation.url);
                } catch {
                    continue;
                }
                const end = citation.end_index;
                if (!["https:", "http:"].includes(url.protocol) || !Number.isInteger(end) || end < cursor || end > characters.length) continue;
                bubble.append(characters.slice(cursor, end).join(""));
                const anchor = document.createElement("a");
                anchor.className = "citation";
                anchor.href = url.href;
                anchor.target = "_blank";
                anchor.rel = "noopener noreferrer";
                anchor.textContent = "[" + (++number) + "]";
                anchor.title = String(citation.title || url.hostname);
                bubble.append(anchor);
                cursor = end;
            }
            bubble.append(characters.slice(cursor).join(""));
        }
        messages.append(bubble);
        messages.scrollTop = messages.scrollHeight;
    }

    async function detectAI() {
        if (location.protocol === "file:") {
            mode.textContent = "Offline mode · Start the launcher to connect AI.";
            return;
        }
        try {
            const response = await fetch("api/status", {cache: "no-store"});
            if (!response.ok) throw new Error();
            aiReady = (await response.json()).ai === true;
            mode.textContent = aiReady ? "AI connected" : "Offline mode · Set an API key to enable AI.";
            research.closest("label").hidden = !aiReady;
        } catch {
            mode.textContent = "Offline mode · Start the launcher to connect AI.";
        }
    }
    const connection = detectAI();

    function offlineReply(userMessage, trip) {
        if (!trip.destination) {
            return "Offline planning guide\n\nAdd a destination or route, approximate dates, and a budget. To shortlist destinations, compare travel time from your departure city, transport costs, weather for your dates, and two activities you want to do.";
        }
        const milliseconds = Date.parse(trip.returnDate) - Date.parse(trip.departure);
        const datedDays = Number.isFinite(milliseconds) && milliseconds >= 0 ? Math.round(milliseconds / 86400000) + 1 : 0;
        const days = datedDays || Number(trip.days) || 3;
        const relaxed = /relax|slow|easy/.test(userMessage.toLowerCase());
        const line = [
            "Day 1 · Arrival, transfer, check-in, and a short walk near your stay.",
            relaxed
                ? "Day 2 · Choose one activity close to your stay and leave the afternoon open."
                : "Day 2 · Group two nearby sights or activities, with a meal and transit break between them."
        ].slice(0, days);
        if (days > 3) {
            const middle = days === 4 ? "Day 3" : `Days 3–${days - 1}`;
            line.push(`${middle} · Pick another area to explore. Add a second base only if the transfer fits your schedule.`);
        }
        if (days > 2) line.push(`Day ${days} · Keep the schedule light and allow time for checkout and the return transfer.`);
        const budget = trip.budget
            ? `Use your ${trip.budget} budget to set separate limits for transport, lodging, daily meals, activities, and a buffer.`
            : "Set a total budget and divide it among transport, lodging, daily meals, activities, and a buffer.";
        return `Offline planning outline · ${trip.destination}\n\n${line.join("\n")}\n\n${budget}\n\nCheck travel times and opening hours before booking. Enable AI for local recommendations and detailed follow-up answers.`;
    }

    function controls(disabled) {
        document.querySelectorAll("#planner button, #chat-form button, #quick-actions button, #reset-chat, #research").forEach((button) => {
            button.disabled = disabled;
        });
        assistant.setAttribute("aria-busy", String(disabled));
    }

    async function send(text, fromPlanner = false) {
        if (busy || !text.trim()) return;
        busy = true;
        controls(true);
        if (fromPlanner) assistant.scrollIntoView({block: "start"});
        addBubble("user", [{text, citations: []}]);
        chatStatus.textContent = "Preparing your reply…";
        const trip = readTrip();
        await connection;
        try {
            if (!aiReady) {
                latest = offlineReply(text, trip);
                fromApi = false;
                addBubble("assistant", [{text: latest, citations: []}]);
                chatStatus.textContent = "";
                return;
            }
            const next = {role: "user", content: text};
            const outgoing = [...conversation.slice(-10), next];
            const response = await fetch("api/chat", {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({messages: outgoing, trip, research: research.checked})
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error);
            const plain = data.parts.map((part) => part.text).join("\n\n");
            const sources = [...new Set(data.parts.flatMap((part) => part.citations.map((citation) => citation.url)))];
            latest = plain + (sources.length ? "\n\nSources\n" + sources.join("\n") : "");
            fromApi = true;
            conversation.push(next, {role: "assistant", content: plain.slice(0, 8000)});
            if (conversation.length > 12) conversation.splice(0, conversation.length - 12);
            addBubble("assistant", data.parts);
            chatStatus.textContent = data.incomplete ? "This reply ended early. Ask the assistant to continue." : "";
        } catch (error) {
            chatStatus.textContent = error.message || "Could not get an AI reply. Try again.";
            if (!fromPlanner && !chatInput.value) chatInput.value = text;
        } finally {
            busy = false;
            controls(false);
            exportButton.disabled = !latest;
        }
    }

    planner.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!field("destination").value.trim()) {
            profileStatus.textContent = "Enter a destination or route.";
            return;
        }
        send("Build a day-by-day itinerary from the trip details. Include transport options, an estimated budget, and what to check before booking.", true);
    });
    chatForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const text = chatInput.value.trim();
        if (busy || !text) return;
        chatInput.value = "";
        send(text);
    });
    byId("quick-actions").addEventListener("click", (event) => {
        if (event.target instanceof HTMLButtonElement) send(event.target.textContent);
    });
    byId("reset-chat").addEventListener("click", () => {
        conversation.length = 0;
        latest = "";
        messages.replaceChildren();
        chatStatus.textContent = "Conversation cleared.";
        exportButton.disabled = true;
        chatInput.focus();
    });
    exportButton.addEventListener("click", () => {
        if (!latest) return;
        const file = new Blob([latest], {type: "text/plain;charset=utf-8"});
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = fromApi ? "fusion-travels-ai-reply.txt" : "fusion-travels-trip-outline.txt";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });
})();
