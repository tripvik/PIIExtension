import * as vscode from 'vscode';
import { CustomPatternManager, CustomPattern } from './customPatterns';

export class SettingsPanelProvider implements vscode.WebviewViewProvider {
    public static readonly viewType = 'piiMasking.settingsPanel';
    private _view?: vscode.WebviewView;
    private patternManager: CustomPatternManager;

    // Pattern library (same as in extension.ts)
    private readonly PATTERN_LIBRARY = {
        'API Tokens': [
            { name: 'AWS_ACCESS_KEY', pattern: 'AKIA[0-9A-Z]{16}', score: 0.95, description: 'AWS Access Key ID' },
            { name: 'GITHUB_TOKEN', pattern: 'ghp_[a-zA-Z0-9]{30,}', score: 0.95, description: 'GitHub Personal Access Token' },
            { name: 'GITHUB_OAUTH', pattern: 'gho_[a-zA-Z0-9]{30,}', score: 0.95, description: 'GitHub OAuth Token' },
            { name: 'STRIPE_SECRET_KEY', pattern: 'sk_live_[a-zA-Z0-9]{20,}', score: 0.95, description: 'Stripe Secret API Key' },
            { name: 'OPENAI_API_KEY', pattern: 'sk-[a-zA-Z0-9\\-]{20,}', score: 0.90, description: 'OpenAI API Key' },
            { name: 'GOOGLE_API_KEY', pattern: 'AIza[0-9A-Za-z\\-_]{35}', score: 0.90, description: 'Google API Key' },
            { name: 'SLACK_TOKEN', pattern: 'xox[baprs]-[0-9]{10,13}-[a-zA-Z0-9]{20,}', score: 0.95, description: 'Slack API Token' }
        ],
        'Auth & Headers': [
            { name: 'JWT_TOKEN', pattern: 'eyJ[a-zA-Z0-9_-]{10,}\\.[a-zA-Z0-9_-]{10,}\\.[a-zA-Z0-9_-]{10,}', score: 0.95, description: 'JSON Web Token' },
            { name: 'BEARER_TOKEN', pattern: 'Bearer [A-Za-z0-9\\-._~+/]+=*', score: 0.85, description: 'Bearer Authorization Token' },
            { name: 'BASIC_AUTH', pattern: 'Basic [A-Za-z0-9+/]+=*', score: 0.85, description: 'Basic Authorization Header' }
        ],
        'Secrets & Keys': [
            { name: 'PRIVATE_KEY', pattern: '-----BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----', score: 0.99, description: 'Private Key Header' },
            { name: 'DATABASE_URL', pattern: '(postgres|mysql|mongodb)://[^\\s]+', score: 0.90, description: 'Database Connection URL' }
        ]
    };

    constructor(private readonly _extensionUri: vscode.Uri, patternManager: CustomPatternManager) {
        this.patternManager = patternManager;
    }

    public resolveWebviewView(
        webviewView: vscode.WebviewView,
        context: vscode.WebviewViewResolveContext,
        _token: vscode.CancellationToken
    ) {
        this._view = webviewView;

        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._extensionUri]
        };

        webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);

        // Handle messages from the webview
        webviewView.webview.onDidReceiveMessage(async (data) => {
            switch (data.type) {
                case 'getPatterns':
                    this._sendPatterns();
                    break;
                case 'getLibrary':
                    this._sendLibrary();
                    break;
                case 'addPattern':
                    await this._addPattern(data.pattern);
                    break;
                case 'updatePattern':
                    await this._updatePattern(data.pattern);
                    break;
                case 'deletePattern':
                    await this._deletePattern(data.name);
                    break;
                case 'importPatterns':
                    await this._importPatterns(data.patterns);
                    break;
                case 'testPattern':
                    this._testPattern(data.pattern, data.text);
                    break;
            }
        });

        // Send initial data
        this._sendPatterns();
        this._sendLibrary();
    }

    private _sendPatterns() {
        const patterns = this.patternManager.getConfiguredPatterns();
        this._view?.webview.postMessage({ type: 'patterns', data: patterns });
    }

    private _sendLibrary() {
        this._view?.webview.postMessage({ type: 'library', data: this.PATTERN_LIBRARY });
    }

    private async _addPattern(pattern: CustomPattern) {
        try {
            await this.patternManager.addPattern(
                pattern.name,
                pattern.pattern,
                pattern.score,
                pattern.description
            );
            this._sendPatterns();
            this._view?.webview.postMessage({ type: 'success', message: `Pattern '${pattern.name}' added!` });
        } catch (error: any) {
            this._view?.webview.postMessage({ type: 'error', message: error.message });
        }
    }

    private async _updatePattern(pattern: CustomPattern) {
        try {
            await this.patternManager.updatePattern(
                pattern.name,
                pattern.pattern,
                pattern.score,
                pattern.description
            );
            this._sendPatterns();
            this._view?.webview.postMessage({ type: 'success', message: `Pattern '${pattern.name}' updated!` });
        } catch (error: any) {
            this._view?.webview.postMessage({ type: 'error', message: error.message });
        }
    }

    private async _deletePattern(name: string) {
        try {
            await this.patternManager.removePattern(name);
            this._sendPatterns();
            this._view?.webview.postMessage({ type: 'success', message: `Pattern '${name}' deleted!` });
        } catch (error: any) {
            this._view?.webview.postMessage({ type: 'error', message: error.message });
        }
    }

    private async _importPatterns(patterns: CustomPattern[]) {
        let added = 0;
        for (const pattern of patterns) {
            try {
                await this.patternManager.addPattern(
                    pattern.name,
                    pattern.pattern,
                    pattern.score,
                    pattern.description
                );
                added++;
            } catch (error) {
                // Pattern might already exist, skip
            }
        }
        this._sendPatterns();
        this._view?.webview.postMessage({ type: 'success', message: `Imported ${added} pattern(s)!` });
    }

    private _testPattern(pattern: string, text: string) {
        try {
            const regex = new RegExp(pattern, 'g');
            const matches = text.match(regex);
            if (matches && matches.length > 0) {
                this._view?.webview.postMessage({
                    type: 'testResult',
                    success: true,
                    message: `Found ${matches.length} match(es): ${matches.join(', ')}`
                });
            } else {
                this._view?.webview.postMessage({
                    type: 'testResult',
                    success: false,
                    message: 'No matches found'
                });
            }
        } catch (error: any) {
            this._view?.webview.postMessage({
                type: 'testResult',
                success: false,
                message: `Invalid regex: ${error.message}`
            });
        }
    }

    public refresh() {
        this._sendPatterns();
    }

    private _getHtmlForWebview(webview: vscode.Webview) {
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>PII Masking Settings</title>
    <style>
        * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
        }
        body {
            font-family: var(--vscode-font-family);
            font-size: var(--vscode-font-size);
            color: var(--vscode-foreground);
            background: var(--vscode-editor-background);
            padding: 12px;
        }
        h2 {
            font-size: 14px;
            font-weight: 600;
            margin-bottom: 12px;
            color: var(--vscode-foreground);
            border-bottom: 1px solid var(--vscode-widget-border);
            padding-bottom: 8px;
        }
        h3 {
            font-size: 12px;
            font-weight: 600;
            margin: 16px 0 8px 0;
            color: var(--vscode-descriptionForeground);
        }
        .section {
            margin-bottom: 20px;
        }
        .form-group {
            margin-bottom: 10px;
        }
        label {
            display: block;
            font-size: 11px;
            color: var(--vscode-descriptionForeground);
            margin-bottom: 4px;
        }
        input, select {
            width: 100%;
            padding: 6px 8px;
            border: 1px solid var(--vscode-input-border);
            background: var(--vscode-input-background);
            color: var(--vscode-input-foreground);
            border-radius: 2px;
            font-size: 12px;
        }
        input:focus, select:focus {
            outline: 1px solid var(--vscode-focusBorder);
        }
        button {
            padding: 6px 12px;
            border: none;
            border-radius: 2px;
            cursor: pointer;
            font-size: 12px;
            margin-right: 4px;
            margin-top: 4px;
        }
        .btn-primary {
            background: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
        }
        .btn-primary:hover {
            background: var(--vscode-button-hoverBackground);
        }
        .btn-secondary {
            background: var(--vscode-button-secondaryBackground);
            color: var(--vscode-button-secondaryForeground);
        }
        .btn-danger {
            background: #d32f2f;
            color: white;
        }
        .btn-small {
            padding: 3px 8px;
            font-size: 11px;
        }
        .pattern-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 11px;
            margin-top: 8px;
        }
        .pattern-table th, .pattern-table td {
            padding: 6px 8px;
            text-align: left;
            border-bottom: 1px solid var(--vscode-widget-border);
        }
        .pattern-table th {
            background: var(--vscode-editor-inactiveSelectionBackground);
            font-weight: 600;
        }
        .pattern-table tr:hover {
            background: var(--vscode-list-hoverBackground);
        }
        .pattern-code {
            font-family: var(--vscode-editor-font-family);
            font-size: 10px;
            color: var(--vscode-textPreformat-foreground);
            background: var(--vscode-textCodeBlock-background);
            padding: 2px 4px;
            border-radius: 2px;
            max-width: 150px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            display: inline-block;
        }
        .message {
            padding: 8px 12px;
            border-radius: 2px;
            margin-bottom: 12px;
            font-size: 12px;
        }
        .message.success {
            background: #1b5e20;
            color: #c8e6c9;
        }
        .message.error {
            background: #b71c1c;
            color: #ffcdd2;
        }
        .library-item {
            display: flex;
            align-items: center;
            padding: 6px 0;
            border-bottom: 1px solid var(--vscode-widget-border);
        }
        .library-item input[type="checkbox"] {
            width: auto;
            margin-right: 8px;
        }
        .library-item-info {
            flex: 1;
        }
        .library-item-name {
            font-weight: 600;
            font-size: 12px;
        }
        .library-item-desc {
            font-size: 10px;
            color: var(--vscode-descriptionForeground);
        }
        .tabs {
            display: flex;
            border-bottom: 1px solid var(--vscode-widget-border);
            margin-bottom: 12px;
        }
        .tab {
            padding: 8px 16px;
            cursor: pointer;
            border-bottom: 2px solid transparent;
            font-size: 12px;
        }
        .tab.active {
            border-bottom-color: var(--vscode-focusBorder);
            color: var(--vscode-focusBorder);
        }
        .tab-content {
            display: none;
        }
        .tab-content.active {
            display: block;
        }
        .empty-state {
            text-align: center;
            padding: 20px;
            color: var(--vscode-descriptionForeground);
        }
        .inline-form {
            display: flex;
            gap: 8px;
            flex-wrap: wrap;
        }
        .inline-form .form-group {
            flex: 1;
            min-width: 100px;
        }
        .inline-form .form-group.small {
            flex: 0.5;
            min-width: 60px;
        }
    </style>
</head>
<body>
    <div id="message"></div>
    
    <div class="tabs">
        <div class="tab active" data-tab="patterns">My Patterns</div>
        <div class="tab" data-tab="add">Add Pattern</div>
        <div class="tab" data-tab="library">Library</div>
        <div class="tab" data-tab="test">Test</div>
    </div>

    <!-- My Patterns Tab -->
    <div id="patterns-tab" class="tab-content active">
        <div id="patterns-list"></div>
    </div>

    <!-- Add Pattern Tab -->
    <div id="add-tab" class="tab-content">
        <div class="section">
            <div class="form-group">
                <label>Pattern Name (UPPER_SNAKE_CASE)</label>
                <input type="text" id="add-name" placeholder="MY_API_KEY">
            </div>
            <div class="form-group">
                <label>Regex Pattern</label>
                <input type="text" id="add-pattern" placeholder="[a-zA-Z0-9]{20,}">
            </div>
            <div class="inline-form">
                <div class="form-group small">
                    <label>Score (0-1)</label>
                    <input type="number" id="add-score" value="0.85" min="0" max="1" step="0.05">
                </div>
                <div class="form-group">
                    <label>Description (optional)</label>
                    <input type="text" id="add-description" placeholder="What this pattern matches">
                </div>
            </div>
            <button class="btn-primary" onclick="addPattern()">Add Pattern</button>
        </div>
    </div>

    <!-- Library Tab -->
    <div id="library-tab" class="tab-content">
        <div id="library-list"></div>
        <button class="btn-primary" onclick="importSelected()" style="margin-top: 12px;">Import Selected</button>
    </div>

    <!-- Test Tab -->
    <div id="test-tab" class="tab-content">
        <div class="section">
            <div class="form-group">
                <label>Regex Pattern</label>
                <input type="text" id="test-pattern" placeholder="AKIA[0-9A-Z]{16}">
            </div>
            <div class="form-group">
                <label>Test Text</label>
                <input type="text" id="test-text" placeholder="My AWS key is AKIAIOSFODNN7EXAMPLE">
            </div>
            <button class="btn-primary" onclick="testPattern()">Test Pattern</button>
            <div id="test-result" style="margin-top: 12px;"></div>
        </div>
    </div>

    <script>
        const vscode = acquireVsCodeApi();
        let patterns = [];
        let library = {};

        // Tab switching
        document.querySelectorAll('.tab').forEach(tab => {
            tab.addEventListener('click', () => {
                document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
                document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                tab.classList.add('active');
                document.getElementById(tab.dataset.tab + '-tab').classList.add('active');
            });
        });

        // Request initial data
        vscode.postMessage({ type: 'getPatterns' });
        vscode.postMessage({ type: 'getLibrary' });

        // Handle messages from extension
        window.addEventListener('message', event => {
            const message = event.data;
            switch (message.type) {
                case 'patterns':
                    patterns = message.data;
                    renderPatterns();
                    break;
                case 'library':
                    library = message.data;
                    renderLibrary();
                    break;
                case 'success':
                    showMessage(message.message, 'success');
                    break;
                case 'error':
                    showMessage(message.message, 'error');
                    break;
                case 'testResult':
                    document.getElementById('test-result').innerHTML = 
                        '<div class="message ' + (message.success ? 'success' : 'error') + '">' + 
                        message.message + '</div>';
                    break;
            }
        });

        function showMessage(text, type) {
            const el = document.getElementById('message');
            el.innerHTML = '<div class="message ' + type + '">' + text + '</div>';
            setTimeout(() => el.innerHTML = '', 3000);
        }

        function renderPatterns() {
            const container = document.getElementById('patterns-list');
            if (patterns.length === 0) {
                container.innerHTML = '<div class="empty-state">No patterns configured.<br>Add a pattern or import from the library.</div>';
                return;
            }
            let html = '<table class="pattern-table"><thead><tr><th>Name</th><th>Pattern</th><th>Score</th><th>Actions</th></tr></thead><tbody>';
            patterns.forEach(p => {
                html += '<tr>';
                html += '<td><strong>' + p.name + '</strong>' + (p.description ? '<br><small>' + p.description + '</small>' : '') + '</td>';
                html += '<td><span class="pattern-code" title="' + escapeHtml(p.pattern) + '">' + escapeHtml(p.pattern) + '</span></td>';
                html += '<td>' + (p.score || 0.85) + '</td>';
                html += '<td><button class="btn-small btn-danger" onclick="deletePattern(\\''+p.name+'\\')">Delete</button></td>';
                html += '</tr>';
            });
            html += '</tbody></table>';
            container.innerHTML = html;
        }

        function renderLibrary() {
            const container = document.getElementById('library-list');
            let html = '';
            for (const [category, items] of Object.entries(library)) {
                html += '<h3>' + category + '</h3>';
                items.forEach((item, index) => {
                    const exists = patterns.some(p => p.name === item.name);
                    html += '<div class="library-item">';
                    html += '<input type="checkbox" id="lib-' + item.name + '" data-category="' + category + '" data-index="' + index + '"' + (exists ? ' disabled' : '') + '>';
                    html += '<div class="library-item-info">';
                    html += '<div class="library-item-name">' + item.name + (exists ? ' ✓' : '') + '</div>';
                    html += '<div class="library-item-desc">' + item.description + '</div>';
                    html += '</div>';
                    html += '</div>';
                });
            }
            container.innerHTML = html;
        }

        function escapeHtml(text) {
            const div = document.createElement('div');
            div.textContent = text;
            return div.innerHTML;
        }

        function addPattern() {
            const name = document.getElementById('add-name').value.trim();
            const pattern = document.getElementById('add-pattern').value.trim();
            const score = parseFloat(document.getElementById('add-score').value) || 0.85;
            const description = document.getElementById('add-description').value.trim();

            if (!name || !pattern) {
                showMessage('Name and pattern are required', 'error');
                return;
            }

            if (!/^[A-Z][A-Z0-9_]*$/.test(name)) {
                showMessage('Name must be UPPER_SNAKE_CASE', 'error');
                return;
            }

            try {
                new RegExp(pattern);
            } catch (e) {
                showMessage('Invalid regex pattern', 'error');
                return;
            }

            vscode.postMessage({
                type: 'addPattern',
                pattern: { name, pattern, score, description: description || undefined }
            });

            // Clear form
            document.getElementById('add-name').value = '';
            document.getElementById('add-pattern').value = '';
            document.getElementById('add-score').value = '0.85';
            document.getElementById('add-description').value = '';
        }

        function deletePattern(name) {
            if (confirm('Delete pattern "' + name + '"?')) {
                vscode.postMessage({ type: 'deletePattern', name });
            }
        }

        function importSelected() {
            const selected = [];
            document.querySelectorAll('#library-list input[type="checkbox"]:checked').forEach(cb => {
                const category = cb.dataset.category;
                const index = parseInt(cb.dataset.index);
                selected.push(library[category][index]);
            });

            if (selected.length === 0) {
                showMessage('No patterns selected', 'error');
                return;
            }

            vscode.postMessage({ type: 'importPatterns', patterns: selected });
        }

        function testPattern() {
            const pattern = document.getElementById('test-pattern').value.trim();
            const text = document.getElementById('test-text').value.trim();

            if (!pattern || !text) {
                showMessage('Pattern and text are required', 'error');
                return;
            }

            vscode.postMessage({ type: 'testPattern', pattern, text });
        }
    </script>
</body>
</html>`;
    }
}
