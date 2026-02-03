import * as vscode from 'vscode';
import * as path from 'path';
import { spawn } from 'child_process';
import { PresidioRunner, DetectionResult, AnonymizationResult, PIIEntity } from './presidioRunner';
import { DockerRunner } from './dockerRunner';
import { CustomPatternManager, CustomPattern } from './customPatterns';
import { SettingsPanelProvider } from './settingsPanel';

let runner: PresidioRunner | DockerRunner | null = null;
let patternManager: CustomPatternManager;
let isDockerRuntime = false;
let debugChannel: vscode.OutputChannel;

export function activate(context: vscode.ExtensionContext) {
    console.log('PII Masking Extension is now active');

    // Create debug output channel
    debugChannel = vscode.window.createOutputChannel('PII Masking Debug');
    debugChannel.appendLine('=== PII Masking Extension Activated ===');
    debugChannel.appendLine(`Timestamp: ${new Date().toISOString()}`);

    // Initialize pattern manager
    patternManager = new CustomPatternManager(context.extensionPath);

    // Initialize runtime
    initializeRuntime(context.extensionPath);

    // Register settings panel
    const settingsProvider = new SettingsPanelProvider(context.extensionUri, patternManager);
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(SettingsPanelProvider.viewType, settingsProvider)
    );

    // Register commands
    context.subscriptions.push(
        vscode.commands.registerCommand('piiExtension.setup', setupPythonEnvironment),
        vscode.commands.registerCommand('piiExtension.setupDocker', setupDockerEnvironment),
        vscode.commands.registerCommand('piiExtension.detectPII', detectPII),
        vscode.commands.registerCommand('piiExtension.maskPII', maskPII),
        vscode.commands.registerCommand('piiExtension.maskSelection', maskSelection),
        vscode.commands.registerCommand('piiExtension.managePatterns', manageCustomPatterns),
        vscode.commands.registerCommand('pii Extension.switchRuntime', switchRuntime)
    );
}

export function deactivate() {
    console.log('PII Masking Extension is deactivated');
    // Stop Docker container if running
    if (isDockerRuntime && runner instanceof DockerRunner) {
        runner.stopContainer();
    }
}

/**
 * Initialize runtime based on configuration
 */
function initializeRuntime(extensionPath: string) {
    const config = vscode.workspace.getConfiguration('piiMasking');
    const runtime = config.get<string>('runtime', 'auto');

    if (runtime === 'docker') {
        runner = new DockerRunner(extensionPath);
        isDockerRuntime = true;
    } else if (runtime === 'python') {
        runner = new PresidioRunner(extensionPath);
        isDockerRuntime = false;
    } else {
        // Auto-detect: try Docker first, fall back to Python
        runner = new DockerRunner(extensionPath);
        isDockerRuntime = true;
    }
}

/**
 * Get custom patterns from pattern manager
 */
function getCustomPatterns(): CustomPattern[] {
    return patternManager.getAllActivePatterns();
}

/**
 * Setup Python environment
 */
async function setupPythonEnvironment() {
    const config = vscode.workspace.getConfiguration('pii Masking');
    const pythonPath = config.get<string>('pythonPath') || 'python';
    const extensionPath = vscode.extensions.getExtension('pii-extension.pii-masking-extension')?.extensionPath;

    if (!extensionPath) {
        vscode.window.showErrorMessage('Could not find extension path');
        return;
    }

    const setupScriptPath = path.join(extensionPath, 'python', 'setup.py');
    const terminal = vscode.window.createTerminal('PII Masking Setup');
    terminal.show();
    terminal.sendText(`${pythonPath} "${setupScriptPath}"`);

    vscode.window.showInformationMessage(
        'Setup is running in the terminal. Please follow the prompts.'
    );
}

/**
 * Setup Docker environment
 */
async function setupDockerEnvironment() {
    const dockerRunner = runner instanceof DockerRunner ? runner : new DockerRunner(vscode.extensions.getExtension('pii-extension.pii-masking-extension')?.extensionPath || '');

    // Check if Docker is installed
    const dockerInstalled = await dockerRunner.checkDockerInstalled();
    if (!dockerInstalled) {
        vscode.window.showErrorMessage(
            'Docker is not installed. Please install Docker Desktop and try again.',
            'Open Docker Website'
        ).then(action => {
            if (action === 'Open Docker Website') {
                vscode.env.openExternal(vscode.Uri.parse('https://www.docker.com/products/docker-desktop'));
            }
        });
        return;
    }

    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: 'Setting up Docker environment for PII Masking...',
        cancellable: false
    }, async (progress) => {
        progress.report({ message: 'Building Docker image...' });
        const buildResult = await dockerRunner.buildImage();

        if (!buildResult.success) {
            vscode.window.showErrorMessage(`Docker build failed: ${buildResult.error}`);
            return;
        }

        progress.report({ message: 'Starting container...' });
        const startResult = await dockerRunner.ensureRunning();

        if (startResult.success) {
            vscode.window.showInformationMessage('Docker environment setup complete!');

            // Switch to Docker runtime
            const config = vscode.workspace.getConfiguration('piiMasking');
            await config.update('runtime', 'docker', vscode.ConfigurationTarget.Global);
            runner = dockerRunner;
            isDockerRuntime = true;
        } else {
            vscode.window.showErrorMessage(`Failed to start container: ${startResult.error}`);
        }
    });
}

/**
 * Switch runtime between Docker and Python
 */
async function switchRuntime() {
    const choice = await vscode.window.showQuickPick([
        { label: 'Docker', description: 'Use Docker container (no Python required)', value: 'docker' },
        { label: 'Python', description: 'Use local Python installation', value: 'python' },
        { label: 'Auto', description: 'Auto-detect (try Docker, fall back to Python)', value: 'auto' }
    ], {
        placeHolder: 'Select runtime mode'
    });

    if (!choice) {
        return;
    }

    const config = vscode.workspace.getConfiguration('piiMasking');
    await config.update('runtime', choice.value, vscode.ConfigurationTarget.Global);

    const extensionPath = vscode.extensions.getExtension('pii-extension.pii-masking-extension')?.extensionPath || '';

    if (choice.value === 'docker') {
        runner = new DockerRunner(extensionPath);
        isDockerRuntime = true;
    } else if (choice.value === 'python') {
        runner = new PresidioRunner(extensionPath);
        isDockerRuntime = false;
    } else {
        runner = new DockerRunner(extensionPath);
        isDockerRuntime = true;
    }

    vscode.window.showInformationMessage(`Runtime switched to: ${choice.label}`);
}

/**
 * Manage custom patterns
 */
async function manageCustomPatterns() {
    const action = await vscode.window.showQuickPick([
        { label: '$(add) Add Custom Pattern', description: 'Add a new regex pattern', value: 'add' },
        { label: '$(edit) Edit Pattern', description: 'Modify an existing pattern', value: 'edit' },
        { label: '$(library) Import from Library', description: 'Import pre-built patterns', value: 'library' },
        { label: '$(trash) Remove Pattern', description: 'Remove an existing pattern', value: 'remove' },
        { label: '$(list-unordered) View All Patterns', description: 'View configured patterns', value: 'view' },
        { label: '$(zap) Test Pattern', description: 'Test a pattern against sample text', value: 'test' }
    ], {
        placeHolder: 'Manage custom PII patterns'
    });

    if (!action) {
        return;
    }

    switch (action.value) {
        case 'add':
            await addCustomPattern();
            break;
        case 'edit':
            await editCustomPattern();
            break;
        case 'library':
            await importFromLibrary();
            break;
        case 'remove':
            await removeCustomPattern();
            break;
        case 'view':
            viewPatterns();
            break;
        case 'test':
            await testPattern();
            break;
    }
}

async function addCustomPattern() {
    // Step 1: Pattern name
    const name = await vscode.window.showInputBox({
        prompt: 'Step 1/4: Enter pattern name (e.g., MY_API_KEY)',
        placeHolder: 'PATTERN_NAME',
        validateInput: (value) => {
            if (!value) { return 'Name is required'; }
            if (!/^[A-Z][A-Z0-9_]*$/.test(value)) {
                return 'Use UPPER_SNAKE_CASE (e.g., MY_API_KEY)';
            }
            return null;
        }
    });

    if (!name) { return; }

    // Step 2: Regex pattern
    const pattern = await vscode.window.showInputBox({
        prompt: 'Step 2/4: Enter regex pattern',
        placeHolder: '[a-zA-Z0-9]{20,}',
        validateInput: (value) => {
            if (!value) { return 'Pattern is required'; }
            try {
                new RegExp(value);
                return null;
            } catch (e: any) {
                return `Invalid regex: ${e.message}`;
            }
        }
    });

    if (!pattern) { return; }

    // Step 3: Score (optional)
    const scoreInput = await vscode.window.showInputBox({
        prompt: 'Step 3/4: Enter confidence score (0.0-1.0)',
        placeHolder: '0.85 (default)',
        validateInput: (value) => {
            if (!value) { return null; } // Optional
            const num = parseFloat(value);
            if (isNaN(num) || num < 0 || num > 1) {
                return 'Score must be between 0.0 and 1.0';
            }
            return null;
        }
    });

    const score = scoreInput ? parseFloat(scoreInput) : 0.85;

    // Step 4: Description (optional)
    const description = await vscode.window.showInputBox({
        prompt: 'Step 4/4: Enter description (optional)',
        placeHolder: 'e.g., Matches my company API keys'
    });

    try {
        await patternManager.addPattern(name, pattern, score, description || undefined);
        vscode.window.showInformationMessage(
            `Pattern '${name}' added successfully and will be detected automatically!`,
            'View Patterns'
        ).then(action => {
            if (action === 'View Patterns') { viewPatterns(); }
        });
    } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to add pattern: ${error.message}`);
    }
}

async function editCustomPattern() {
    const patterns = patternManager.getConfiguredPatterns();

    if (patterns.length === 0) {
        vscode.window.showInformationMessage('No custom patterns configured. Add one first!');
        return;
    }

    const choice = await vscode.window.showQuickPick(
        patterns.map(p => ({
            label: p.name,
            description: p.pattern,
            detail: p.description || `Score: ${p.score || 0.85}`,
            pattern: p
        })),
        { placeHolder: 'Select pattern to edit' }
    );

    if (!choice) { return; }

    const existing = choice.pattern;

    // Edit pattern regex
    const newPattern = await vscode.window.showInputBox({
        prompt: `Edit regex pattern for ${existing.name}`,
        value: existing.pattern,
        validateInput: (value) => {
            if (!value) { return 'Pattern is required'; }
            try {
                new RegExp(value);
                return null;
            } catch (e: any) {
                return `Invalid regex: ${e.message}`;
            }
        }
    });

    if (!newPattern) { return; }

    // Edit score
    const newScoreInput = await vscode.window.showInputBox({
        prompt: 'Edit confidence score (0.0-1.0)',
        value: String(existing.score || 0.85),
        validateInput: (value) => {
            if (!value) { return null; }
            const num = parseFloat(value);
            if (isNaN(num) || num < 0 || num > 1) {
                return 'Score must be between 0.0 and 1.0';
            }
            return null;
        }
    });

    const newScore = newScoreInput ? parseFloat(newScoreInput) : 0.85;

    // Edit description
    const newDescription = await vscode.window.showInputBox({
        prompt: 'Edit description (optional)',
        value: existing.description || ''
    });

    try {
        await patternManager.updatePattern(existing.name, newPattern, newScore, newDescription || undefined);
        vscode.window.showInformationMessage(`Pattern '${existing.name}' updated successfully!`);
    } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to update pattern: ${error.message}`);
    }
}

// Pre-built pattern library
const PATTERN_LIBRARY = {
    'API Tokens': [
        { name: 'AWS_ACCESS_KEY', pattern: 'AKIA[0-9A-Z]{16}', score: 0.95, description: 'AWS Access Key ID' },
        { name: 'GITHUB_TOKEN', pattern: 'ghp_[a-zA-Z0-9]{30,}', score: 0.95, description: 'GitHub Personal Access Token' },
        { name: 'GITHUB_OAUTH', pattern: 'gho_[a-zA-Z0-9]{30,}', score: 0.95, description: 'GitHub OAuth Token' },
        { name: 'STRIPE_SECRET_KEY', pattern: 'sk_live_[a-zA-Z0-9]{20,}', score: 0.95, description: 'Stripe Secret API Key' },
        { name: 'STRIPE_PUBLISHABLE', pattern: 'pk_live_[a-zA-Z0-9]{20,}', score: 0.90, description: 'Stripe Publishable Key' },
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
        { name: 'AWS_SECRET_KEY', pattern: '[A-Za-z0-9/+=]{40}', score: 0.6, description: 'AWS Secret Access Key (lower confidence)' },
        { name: 'DATABASE_URL', pattern: '(postgres|mysql|mongodb)://[^\\s]+', score: 0.90, description: 'Database Connection URL' }
    ]
};

async function importFromLibrary() {
    // Show categories
    const categories = Object.keys(PATTERN_LIBRARY);
    const categoryChoice = await vscode.window.showQuickPick(
        categories.map(c => ({ label: c, value: c })),
        { placeHolder: 'Select a category' }
    );

    if (!categoryChoice) { return; }

    const patterns = PATTERN_LIBRARY[categoryChoice.value as keyof typeof PATTERN_LIBRARY];
    const existingPatterns = patternManager.getConfiguredPatterns();
    const existingNames = existingPatterns.map(p => p.name);

    // Show patterns in category with multi-select
    const patternChoices = await vscode.window.showQuickPick(
        patterns.map(p => ({
            label: p.name,
            description: existingNames.includes(p.name) ? '(already added)' : p.description,
            detail: p.pattern,
            picked: false,
            pattern: p,
            alreadyExists: existingNames.includes(p.name)
        })).filter(p => !p.alreadyExists),
        {
            placeHolder: 'Select patterns to import (multi-select)',
            canPickMany: true
        }
    );

    if (!patternChoices || patternChoices.length === 0) {
        vscode.window.showInformationMessage('No patterns selected');
        return;
    }

    let added = 0;
    for (const choice of patternChoices) {
        try {
            await patternManager.addPattern(
                choice.pattern.name,
                choice.pattern.pattern,
                choice.pattern.score,
                choice.pattern.description
            );
            added++;
        } catch (error: any) {
            console.error(`Failed to add ${choice.pattern.name}: ${error.message}`);
        }
    }

    vscode.window.showInformationMessage(
        `Imported ${added} pattern(s) from ${categoryChoice.value}!`,
        'View Patterns'
    ).then(action => {
        if (action === 'View Patterns') { viewPatterns(); }
    });
}

async function testPattern() {
    const pattern = await vscode.window.showInputBox({
        prompt: 'Enter regex pattern to test',
        placeHolder: '[a-zA-Z0-9]{20,}'
    });

    if (!pattern) { return; }

    try {
        new RegExp(pattern);
    } catch (e: any) {
        vscode.window.showErrorMessage(`Invalid regex: ${e.message}`);
        return;
    }

    const testText = await vscode.window.showInputBox({
        prompt: 'Enter sample text to test against',
        placeHolder: 'e.g., My API key is AKIAIOSFODNN7EXAMPLE'
    });

    if (!testText) { return; }

    const regex = new RegExp(pattern, 'g');
    const matches = testText.match(regex);

    if (matches && matches.length > 0) {
        vscode.window.showInformationMessage(
            `✅ Found ${matches.length} match(es): ${matches.join(', ')}`
        );
    } else {
        vscode.window.showWarningMessage('❌ No matches found. Check your pattern.');
    }
}

async function removeCustomPattern() {
    const patterns = patternManager.getConfiguredPatterns();

    if (patterns.length === 0) {
        vscode.window.showInformationMessage('No custom patterns configured');
        return;
    }

    const choice = await vscode.window.showQuickPick(
        patterns.map(p => ({
            label: p.name,
            description: p.pattern,
            detail: p.description,
            value: p.name
        })),
        { placeHolder: 'Select pattern to remove' }
    );

    if (!choice) { return; }

    const confirm = await vscode.window.showWarningMessage(
        `Remove pattern '${choice.value}'?`,
        { modal: true },
        'Remove'
    );

    if (confirm !== 'Remove') { return; }

    try {
        await patternManager.removePattern(choice.value);
        vscode.window.showInformationMessage(`Pattern '${choice.value}' removed`);
    } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to remove pattern: ${error.message}`);
    }
}

function viewPatterns() {
    const allPatterns = patternManager.getAllActivePatterns();
    const outputChannel = vscode.window.createOutputChannel('PII Custom Patterns');
    outputChannel.clear();
    outputChannel.appendLine('=== Custom PII Patterns ===\n');

    if (allPatterns.length === 0) {
        outputChannel.appendLine('No custom patterns configured.');
        outputChannel.appendLine('\nTip: Use "PII Masking: Manage Custom Patterns" to add patterns.');
    } else {
        allPatterns.forEach((p, index) => {
            outputChannel.appendLine(`${index + 1}. ${p.name}`);
            outputChannel.appendLine(`   Pattern: ${p.pattern}`);
            outputChannel.appendLine(`   Score: ${p.score || 0.85}`);
            if (p.description) {
                outputChannel.appendLine(`   Description: ${p.description}`);
            }
            outputChannel.appendLine('');
        });
    }

    outputChannel.show();
}

async function enableTokenDetection() {
    const config = vscode.workspace.getConfiguration('piiMasking');
    await config.update('enableTokenPatterns', true, vscode.ConfigurationTarget.Global);

    vscode.window.showInformationMessage(
        'Token detection enabled! Use "Import from Library" for pre-built patterns.',
        'Import Patterns'
    ).then(action => {
        if (action === 'Import Patterns') {
            importFromLibrary();
        }
    });
}

/**
 * Detect PII in the active document
 */
async function detectPII() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showWarningMessage('No active editor found');
        return;
    }

    if (!runner) {
        vscode.window.showErrorMessage('Runtime not initialized');
        return;
    }

    // Check installation/health
    if (isDockerRuntime) {
        const dockerRunner = runner as DockerRunner;
        const dockerInstalled = await dockerRunner.checkDockerInstalled();
        if (!dockerInstalled) {
            const action = await vscode.window.showErrorMessage(
                'Docker is not installed',
                'Setup Docker'
            );
            if (action === 'Setup Docker') {
                await setupDockerEnvironment();
            }
            return;
        }

        const ensureResult = await dockerRunner.ensureRunning();
        if (!ensureResult.success) {
            vscode.window.showErrorMessage(`Docker error: ${ensureResult.error}`);
            return;
        }
    } else {
        const pythonRunner = runner as PresidioRunner;
        const installCheck = await pythonRunner.checkInstallation();
        if (!installCheck.installed) {
            const action = await vscode.window.showErrorMessage(
                installCheck.error || 'Presidio is not installed',
                'Setup Now'
            );
            if (action === 'Setup Now') {
                await setupPythonEnvironment();
            }
            return;
        }
    }

    const text = editor.document.getText();
    const customPatterns = getCustomPatterns();

    try {
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: `Detecting PII (${isDockerRuntime ? 'Docker' : 'Python'})...`,
            cancellable: false
        }, async () => {
            const config = vscode.workspace.getConfiguration('piiMasking');
            const entities = config.get<string[]>('entities', []);

            // Debug logging
            debugChannel.appendLine('\n=== DETECT PII REQUEST ===');
            debugChannel.appendLine(`Timestamp: ${new Date().toISOString()}`);
            debugChannel.appendLine(`Runtime: ${isDockerRuntime ? 'Docker' : 'Python'}`);
            debugChannel.appendLine(`Text length: ${text.length} chars`);
            debugChannel.appendLine(`Entities from config: ${JSON.stringify(entities)}`);
            debugChannel.appendLine(`Custom patterns count: ${customPatterns.length}`);
            debugChannel.show(true);

            let result: DetectionResult | AnonymizationResult;
            if (isDockerRuntime) {
                result = await (runner as DockerRunner).detectPII(text, entities, customPatterns);
            } else {
                result = await (runner as PresidioRunner).detectPII(text, entities, customPatterns);
            }

            // Debug response
            debugChannel.appendLine('\n=== DETECT PII RESPONSE ===');
            debugChannel.appendLine(`Success: ${result.success}`);
            debugChannel.appendLine(`Items count: ${result.items_count}`);
            debugChannel.appendLine(`Error: ${result.error || 'none'}`);
            debugChannel.appendLine(`Detected entities: ${JSON.stringify(result.detected_entities, null, 2)}`);

            if (!result.success) {
                vscode.window.showErrorMessage(`Detection failed: ${result.error}`);
                return;
            }

            if (result.items_count === 0) {
                vscode.window.showInformationMessage('No PII detected in the document');
                return;
            }

            // Show results
            const outputChannel = vscode.window.createOutputChannel('PII Detection Results');
            outputChannel.clear();
            outputChannel.appendLine(`Found ${result.items_count} PII entities:\n`);

            result.detected_entities?.forEach((entity: PIIEntity, index: number) => {
                outputChannel.appendLine(`${index + 1}. [${entity.entity_type}] "${entity.text}" (score: ${entity.score.toFixed(2)})`);
                outputChannel.appendLine(`   Position: ${entity.start}-${entity.end}\n`);
            });

            outputChannel.show();

            vscode.window.showInformationMessage(
                `Detected ${result.items_count} PII entities. View results in Output panel.`,
                'View Results'
            ).then(action => {
                if (action === 'View Results') {
                    outputChannel.show();
                }
            });
        });
    } catch (error) {
        vscode.window.showErrorMessage(`Detection error: ${error}`);
    }
}

/**
 * Mask PII in the active document
 */
async function maskPII() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showWarningMessage('No active editor found');
        return;
    }

    if (!runner) {
        vscode.window.showErrorMessage('Runtime not initialized');
        return;
    }

    const document = editor.document;
    const text = document.getText();
    const customPatterns = getCustomPatterns();

    try {
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: `Masking PII (${isDockerRuntime ? 'Docker' : 'Python'})...`,
            cancellable: false
        }, async () => {
            const config = vscode.workspace.getConfiguration('piiMasking');
            const entities = config.get<string[]>('entities', []);
            const maskingPattern = config.get<string>('maskingPattern', 'replace');

            // Debug logging
            debugChannel.appendLine('\n=== MASK PII REQUEST ===');
            debugChannel.appendLine(`Timestamp: ${new Date().toISOString()}`);
            debugChannel.appendLine(`Runtime: ${isDockerRuntime ? 'Docker' : 'Python'}`);
            debugChannel.appendLine(`Text length: ${text.length} chars`);
            debugChannel.appendLine(`Text preview: ${text.substring(0, 200)}...`);
            debugChannel.appendLine(`Entities from config: ${JSON.stringify(entities)}`);
            debugChannel.appendLine(`Masking pattern: ${maskingPattern}`);
            debugChannel.appendLine(`Custom patterns count: ${customPatterns.length}`);
            debugChannel.show(true);

            let result: AnonymizationResult;
            if (isDockerRuntime) {
                result = await (runner as DockerRunner).anonymizePII(text, entities, maskingPattern, customPatterns);
            } else {
                result = await (runner as PresidioRunner).anonymizePII(text, entities, maskingPattern, customPatterns);
            }

            // Debug response
            debugChannel.appendLine('\n=== MASK PII RESPONSE ===');
            debugChannel.appendLine(`Success: ${result.success}`);
            debugChannel.appendLine(`Items count: ${result.items_count}`);
            debugChannel.appendLine(`Error: ${result.error || 'none'}`);
            debugChannel.appendLine(`Detected entities: ${JSON.stringify(result.detected_entities, null, 2)}`);
            debugChannel.appendLine(`Anonymized text preview: ${result.anonymized_text?.substring(0, 200) || 'N/A'}...`);

            if (!result.success) {
                vscode.window.showErrorMessage(`Masking failed: ${result.error}`);
                return;
            }

            if (result.items_count === 0) {
                vscode.window.showInformationMessage('No PII detected in the document');
                return;
            }

            // Replace document
            const fullRange = new vscode.Range(
                document.positionAt(0),
                document.positionAt(text.length)
            );

            await editor.edit(editBuilder => {
                editBuilder.replace(fullRange, result.anonymized_text || '');
            });

            vscode.window.showInformationMessage(
                `Masked ${result.items_count} PII entities in the document`
            );
        });
    } catch (error) {
        vscode.window.showErrorMessage(`Masking error: ${error}`);
    }
}

/**
 * Mask PII in selected text
 */
async function maskSelection() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showWarningMessage('No active editor found');
        return;
    }

    const selection = editor.selection;
    if (selection.isEmpty) {
        vscode.window.showWarningMessage('No text selected');
        return;
    }

    if (!runner) {
        vscode.window.showErrorMessage('Runtime not initialized');
        return;
    }

    const text = editor.document.getText(selection);
    const customPatterns = getCustomPatterns();

    try {
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'Masking PII in selection...',
            cancellable: false
        }, async () => {
            const config = vscode.workspace.getConfiguration('piiMasking');
            const entities = config.get<string[]>('entities', []);
            const maskingPattern = config.get<string>('maskingPattern', 'replace');

            let result: AnonymizationResult;
            if (isDockerRuntime) {
                result = await (runner as DockerRunner).anonymizePII(text, entities, maskingPattern, customPatterns);
            } else {
                result = await (runner as PresidioRunner).anonymizePII(text, entities, maskingPattern, customPatterns);
            }

            if (!result.success) {
                vscode.window.showErrorMessage(`Masking failed: ${result.error}`);
                return;
            }

            if (result.items_count === 0) {
                vscode.window.showInformationMessage('No PII detected in selection');
                return;
            }

            await editor.edit(editBuilder => {
                editBuilder.replace(selection, result.anonymized_text || '');
            });

            vscode.window.showInformationMessage(
                `Masked ${result.items_count} PII entities in selection`
            );
        });
    } catch (error) {
        vscode.window.showErrorMessage(`Masking error: ${error}`);
    }
}
