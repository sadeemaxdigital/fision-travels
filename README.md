# Fusion Travels

## Open the site

1. Extract the ZIP and open a terminal inside the `fision travels` folder.
2. Run `python3 serve.py`.
3. Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser.

The launcher connects the original homepage menu, both Plan Your Trip buttons, the destination and blog cards, and the WhatsApp hotline. The original `index.html` stays byte-for-byte intact. The new pages can also be opened directly, starting with `services.html`, with an offline planning outline available.

## Enable AI on Ubuntu

Stop the launcher with **Ctrl+C** first if it is running. Enter these commands in the same terminal. Paste your OpenAI API key when prompted.

```bash
read -rsp 'OpenAI API key: ' OPENAI_API_KEY
echo
export OPENAI_API_KEY
python3 serve.py
```

Refresh the Plan Your Trip page. The assistant should show **AI connected**. The launcher uses the OpenAI Responses API with `gpt-5.4-mini` by default. Set the optional `OPENAI_MODEL` environment variable to use another compatible model. API usage is billed through the API account. The key stays in the local server environment. When you ask the assistant a question in AI mode, it sends your trip fields and recent messages to OpenAI. Select **Research online and include sources** to request web research.

The planner supports flexible dates, any destination or route, budgets, group size, and interests. Save the trip fields in your browser, download the latest reply as text, or share the trip brief on WhatsApp. WhatsApp uses the number shown in the original site, formatted with the US country code. Confirm the number is associated with the intended WhatsApp account before using it for customers.

The launcher listens on your own computer. To use another local port, run `python3 serve.py --port 8080` and open [http://127.0.0.1:8080](http://127.0.0.1:8080).

## Assistant and customer feedback

Use the floating **AI Assistant** button at the bottom right to open chat from any page. On the trip planner, it opens your current conversation. The launcher enables the button on the original homepage.

The **About Us** page includes a customer feed and a review form. Reviews are saved in the current browser and stay there when you reload. The **Our Clients** page links to the feedback section.
