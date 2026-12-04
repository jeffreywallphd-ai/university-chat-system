This document specifies the installation and configuration of Cline as a developer tool.

### Create Rules
1. Always configure Cline harnesses in markdown file type for easier ingestion by Cline Agent

### Requirements
- Visual Studio Code
- Cline Extension
- Open Router Account and API Key

### Installation Steps

#### 1. Install the Cline extension
1. Open Visual Studio Code.
2. Open the Extensions library with `Ctrl+Shift+X` (macOS: `Cmd+Shift+X`).
3. Search for `Cline`. Choose the extension published by `saoudrizwan` (ID: `saoudrizwan.claude-dev`).
4. Click **Install**. If VS Code asks whether you trust the publisher, confirm the publisher name first.
5. Click the Cline icon in the sidebar to open the Cline panel.

Alternative: install from a terminal.

```powershell
code --install-extension saoudrizwan.claude-dev
```

#### 2. Create an OpenRouter API key
1. Sign in at https://openrouter.ai
2. Add credits to your account if you plan to use paid models.
3. Open https://openrouter.ai/settings/keys and create a new key.
4. Copy the key and store it somewhere safe, such as a password manager.

**Never** paste the key into a file in this repository, a chat message, or a screenshot. If a key is exposed, delete it in OpenRouter and create a new one.

#### 3. Connect Cline to OpenRouter
1. In the Cline panel, click the settings (gear) icon. On first launch, choose the option to bring your own API key.
2. Set **API Provider** to **OpenRouter**.
3. Paste your key into the **OpenRouter API Key** field.
4. Choose a model from the **Model** dropdown. Check its price before using it.
5. Leave the custom base URL turned off.
6. If you choose a Gemini model, check **Enable Prompt Caching**.
7. Save or close the settings.

#### 4. Open the project and check the rules
1. Select **File > Open Folder** and open the `university-chat-system` root folder.
2. In the Cline panel, click the scale icon (left of the model selector) to open the Rules panel.
3. Confirm that `ALWAYS.md` from `.cline/rules/` is listed and toggled on.

Put workspace rules in `.cline/rules/` as markdown files. The **new rule** option in the Rules panel saves to `.clinerules/` instead, so move new rules into `.cline/rules/` to keep them in one place.

#### 5. Set safe approval settings
1. Open the **Auto Approve** settings in the Cline panel.
2. Leave file edits, terminal commands, browser actions, and MCP tools set to require your approval.
3. Keep **YOLO mode** off. It approves every action without asking, including destructive commands.

Rules guide the model but do not guarantee its behavior. Read each file change and command before approving it, especially anything that touches `.env`, `.gitignore`, or YAML files.

#### 6. Verify the setup
1. Switch Cline to **Plan** mode.
2. Enter: `Summarize the rules you must follow in this workspace. Do not edit any files.`
3. A reply that reflects `ALWAYS.md` confirms that the key, model, and rules are working.
4. Switch to **Act** mode when you are ready for Cline to make changes.

### Troubleshooting
| Problem | What to check |
| --- | --- |
| Cline icon is missing | Confirm the extension is enabled, then restart VS Code. |
| Authentication error | Re-paste the key and confirm it is still active in OpenRouter. |
| Insufficient credits error | Add credits in OpenRouter or choose a different model. |
| Rules are not applied | Confirm the project root folder is open and the rule is toggled on. |
| `code` command is not recognized | Install from the Extensions view, or add VS Code to your PATH. |

### References
- Installing Cline: https://docs.cline.bot/getting-started/installing-cline
- OpenRouter setup: https://docs.cline.bot/provider-config/openrouter
- Cline rules: https://docs.cline.bot/customization/cline-rules
- Auto Approve: https://docs.cline.bot/features/auto-approve
