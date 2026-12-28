---
description: A real Chromium browser for an agent, how the user watches it and signs in to websites, and the browser tools
---

# Browser

An agent can use Chromium to open pages, click and fill in forms. Turn on **Browser** in the agent's details under **Tools**, then watch it in the **Browser** tab of the side panel.

Click **Take control** to use the browser yourself, and **Return control** when you are done. This is how you sign in to a website for the agent: it stays signed in and can use the site as you. What you type is hidden from it.

## For agents

In `agent.yaml`: `tools: [browser]`.

| Tool | Does | Default |
| --- | --- | --- |
| `browser_open` | Opens an address and returns the elements to click or fill, with refs such as `e5` | allow |
| `browser_read` | Reads the page as text with refs, up to 30,000 characters. `interactive_only` leaves out plain text | allow |
| `browser_scroll` | Scrolls `up` or `down`, by 800 `pixels` or as many as given | allow |
| `browser_screenshot` | Takes a picture of the visible part. Refused while the page shows what the user typed | allow |
| `browser_act` | `click`, `fill`, `select`, `check`, `uncheck` or `press`. Returns the elements afterwards | ask |

- `browser_act` needs the `ref` of an element from the last view of the page. For `press`, give only a key in `text`, such as `Enter` or `Control+a`.
- If a site needs a sign-in, ask the user to take control and sign in. Do not ask for passwords in the chat.
- While the user has control, the agent waits. Afterwards the page may be different, so read it again.
- Each agent has its own browser with its own sign-ins, and one page. Only one of its conversations can use it at a time: others get an error and have to try again later.
- The browser also reaches the local network and the server.
- To only read a public page, `web_fetch` is faster, see [Web](web.md).
