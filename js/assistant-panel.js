(() => {
    "use strict";

    const compact = new URLSearchParams(location.search).get("assistant") === "compact";
    if (compact && document.getElementById("travel-assistant")) {
        document.body.classList.add("assistant-compact");
        return;
    }

    const launcher = document.createElement("button");
    launcher.className = "assistant-launcher";
    launcher.type = "button";
    launcher.setAttribute("aria-haspopup", "dialog");
    launcher.setAttribute("aria-controls", "assistant-drawer");
    launcher.setAttribute("aria-expanded", "false");
    launcher.innerHTML = '<span class="assistant-icon" aria-hidden="true">✦</span><span>AI Assistant</span>';

    const drawer = document.createElement("dialog");
    drawer.className = "assistant-drawer";
    drawer.id = "assistant-drawer";
    drawer.setAttribute("aria-labelledby", "assistant-drawer-title");
    drawer.innerHTML = `<div class="drawer-heading">
        <div><p id="assistant-drawer-title">AI Travel Assistant</p></div>
        <button type="button" class="drawer-close" aria-label="Close assistant" autofocus>×</button>
      </div>
      <div class="drawer-content"></div>`;

    const close = drawer.querySelector(".drawer-close");
    const content = drawer.querySelector(".drawer-content");
    const assistant = document.getElementById("travel-assistant");
    const home = assistant?.parentElement;
    const next = assistant?.nextSibling;

    launcher.addEventListener("click", () => {
        if (assistant) {
            content.append(assistant);
        } else if (!content.hasChildNodes()) {
            const frame = document.createElement("iframe");
            frame.title = "Trip planning chat";
            frame.src = "plan-your-trip.html?assistant=compact";
            content.append(frame);
        }
        drawer.showModal();
        launcher.setAttribute("aria-expanded", "true");
    });
    close.addEventListener("click", () => drawer.close());
    drawer.addEventListener("close", () => {
        if (assistant) home.insertBefore(assistant, next);
        launcher.setAttribute("aria-expanded", "false");
        launcher.focus();
    });
    drawer.addEventListener("click", (event) => {
        if (event.target !== drawer) return;
        const {left, right, top, bottom} = drawer.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) drawer.close();
    });
    document.body.append(launcher, drawer);

    const reviewForm = document.getElementById("review-form");
    if (!reviewForm) return;

    const list = document.getElementById("review-list");
    const empty = document.getElementById("review-empty");
    const status = reviewForm.querySelector(".form-status");
    const key = "fusion-travels-reviews-v1";
    let reviews = [];

    function isReview(item) {
        return item && typeof item.reviewer === "string" && typeof item.destination === "string"
            && typeof item.review === "string" && Number.isInteger(item.rating)
            && item.rating >= 1 && item.rating <= 5;
    }

    function renderReviews() {
        list.replaceChildren();
        empty.hidden = reviews.length > 0;
        for (const review of reviews) {
            const card = document.createElement("article");
            card.className = "review-card";
            const rating = document.createElement("p");
            rating.className = "review-rating";
            rating.setAttribute("aria-label", review.rating + " out of 5 stars");
            rating.textContent = "★".repeat(review.rating) + "☆".repeat(5 - review.rating);
            const title = document.createElement("h3");
            title.textContent = review.destination;
            const quote = document.createElement("blockquote");
            quote.textContent = review.review;
            const name = document.createElement("p");
            name.className = "review-author";
            name.textContent = review.reviewer;
            card.append(rating, title, quote, name);
            list.append(card);
        }
    }

    try {
        const saved = JSON.parse(localStorage.getItem(key) || "[]");
        if (Array.isArray(saved)) reviews = saved.filter(isReview).slice(0, 20);
    } catch {
        status.textContent = "Saved reviews could not be loaded.";
    }
    renderReviews();

    reviewForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const data = new FormData(reviewForm);
        const review = {
            reviewer: data.get("reviewer").trim(),
            destination: data.get("destination").trim(),
            rating: Number(data.get("rating")),
            review: data.get("review").trim()
        };
        if (!review.reviewer || !review.destination || !review.review || !isReview(review)) {
            status.textContent = "Complete all fields and choose a rating.";
            return;
        }
        const updated = [review, ...reviews].slice(0, 20);
        try {
            localStorage.setItem(key, JSON.stringify(updated));
        } catch {
            status.textContent = "This browser could not save your review.";
            return;
        }
        reviews = updated;
        renderReviews();
        reviewForm.reset();
        status.textContent = "Review saved in this browser.";
    });
})();
