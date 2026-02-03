import * as vscode from 'vscode';
import { spawn, ChildProcess } from 'child_process';
import * as path from 'path';

export interface PIIEntity {
    entity_type: string;
    start: number;
    end: number;
    score: number;
    text: string;
}

export interface DetectionResult {
    success: boolean;
    detected_entities?: PIIEntity[];
    items_count?: number;
    error?: string;
}

export interface AnonymizationResult {
    success: boolean;
    anonymized_text?: string;
    detected_entities?: PIIEntity[];
    items_count?: number;
    error?: string;
}

export class PresidioRunner {
    private pythonPath: string;
    private scriptPath: string;

    constructor(extensionPath: string) {
        const config = vscode.workspace.getConfiguration('piiMasking');
        this.pythonPath = config.get<string>('pythonPath') || 'python';
        this.scriptPath = path.join(extensionPath, 'python', 'pii_detector.py');
    }

    /**
     * Check if Python and Presidio are installed
     */
    async checkInstallation(): Promise<{ installed: boolean; error?: string }> {
        return new Promise((resolve) => {
            const process = spawn(this.pythonPath, ['-c', 'import presidio_analyzer; import presidio_anonymizer; print("OK")']);

            let output = '';
            let errorOutput = '';

            process.stdout.on('data', (data) => {
                output += data.toString();
            });

            process.stderr.on('data', (data) => {
                errorOutput += data.toString();
            });

            process.on('close', (code) => {
                if (code === 0 && output.includes('OK')) {
                    resolve({ installed: true });
                } else {
                    resolve({
                        installed: false,
                        error: `Presidio not installed. ${errorOutput || 'Please run "PII Masking: Setup Python Environment" command.'}`
                    });
                }
            });

            process.on('error', (err) => {
                resolve({
                    installed: false,
                    error: `Python not found: ${err.message}. Please install Python 3.7+ and update the pythonPath setting.`
                });
            });
        });
    }

    /**
     * Detect PII in text
     */
    async detectPII(text: string, entities?: string[], customPatterns?: any[]): Promise<DetectionResult> {
        const config = vscode.workspace.getConfiguration('piiMasking');
        const configEntities = entities && entities.length > 0 ? entities : config.get<string[]>('entities') || [];

        const input = {
            action: 'detect',
            text: text,
            entities: configEntities,
            language: 'en',
            custom_patterns: customPatterns || []
        };

        return this.runPythonScript(input);
    }

    /**
     * Anonymize PII in text
     */
    async anonymizePII(text: string, entities?: string[], maskingPattern?: string, customPatterns?: any[]): Promise<AnonymizationResult> {
        const config = vscode.workspace.getConfiguration('piiMasking');
        const configEntities = entities && entities.length > 0 ? entities : config.get<string[]>('entities') || [];
        const pattern = maskingPattern || config.get<string>('maskingPattern') || 'replace';

        const input = {
            action: 'anonymize',
            text: text,
            entities: configEntities,
            masking_pattern: pattern,
            language: 'en',
            custom_patterns: customPatterns || []
        };

        return this.runPythonScript(input);
    }

    /**
     * Run Python script with JSON input/output
     */
    private runPythonScript(input: any): Promise<any> {
        return new Promise((resolve, reject) => {
            const process = spawn(this.pythonPath, [this.scriptPath]);

            let output = '';
            let errorOutput = '';

            process.stdout.on('data', (data) => {
                output += data.toString();
            });

            process.stderr.on('data', (data) => {
                errorOutput += data.toString();
            });

            process.on('close', (code) => {
                try {
                    if (output) {
                        const result = JSON.parse(output);
                        resolve(result);
                    } else {
                        reject(new Error(`Python script failed: ${errorOutput || 'No output received'}`));
                    }
                } catch (err) {
                    reject(new Error(`Failed to parse Python output: ${output}\nError: ${errorOutput}`));
                }
            });

            process.on('error', (err) => {
                reject(new Error(`Failed to start Python process: ${err.message}`));
            });

            // Send input data to Python script via stdin
            process.stdin.write(JSON.stringify(input));
            process.stdin.end();
        });
    }
}
