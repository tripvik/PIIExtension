import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

export interface CustomPattern {
    name: string;
    pattern: string;
    score?: number;
    description?: string;
}

export interface PatternCategory {
    [key: string]: CustomPattern;
}

export interface PatternLibrary {
    API_TOKENS?: PatternCategory;
    HEADERS?: PatternCategory;
    SECRETS?: PatternCategory;
    [key: string]: PatternCategory | undefined;
}

export class CustomPatternManager {
    private extensionPath: string;
    private builtInPatterns: PatternLibrary | null = null;

    constructor(extensionPath: string) {
        this.extensionPath = extensionPath;
    }

    /**
     * Load built-in patterns from JSON file
     */
    loadBuiltInPatterns(): PatternLibrary {
        if (this.builtInPatterns) {
            return this.builtInPatterns;
        }

        try {
            const patternsPath = path.join(this.extensionPath, 'docker', 'custom_patterns.json');
            const content = fs.readFileSync(patternsPath, 'utf-8');
            this.builtInPatterns = JSON.parse(content);
            return this.builtInPatterns!;
        } catch (error) {
            console.error('Failed to load built-in patterns:', error);
            return {};
        }
    }

    /**
     * Get patterns from configuration
     */
    getConfiguredPatterns(): CustomPattern[] {
        const config = vscode.workspace.getConfiguration('piiMasking');
        return config.get<CustomPattern[]>('customPatterns', []);
    }

    /**
     * Get enabled built-in token patterns
     */
    getEnabledTokenPatterns(): CustomPattern[] {
        const config = vscode.workspace.getConfiguration('piiMasking');
        const enableTokenPatterns = config.get<boolean>('enableTokenPatterns', false);

        if (!enableTokenPatterns) {
            return [];
        }

        const tokenTypes = config.get<string[]>('tokenTypes', []);
        const builtIn = this.loadBuiltInPatterns();
        const patterns: CustomPattern[] = [];

        // Get all API tokens
        if (builtIn.API_TOKENS) {
            for (const [name, pattern] of Object.entries(builtIn.API_TOKENS)) {
                if (tokenTypes.length === 0 || tokenTypes.includes(name)) {
                    patterns.push({
                        name,
                        pattern: pattern.pattern,
                        score: pattern.score
                    });
                }
            }
        }

        // Get all headers
        if (builtIn.HEADERS) {
            for (const [name, pattern] of Object.entries(builtIn.HEADERS)) {
                patterns.push({
                    name,
                    pattern: pattern.pattern,
                    score: pattern.score
                });
            }
        }

        // Get all secrets
        if (builtIn.SECRETS) {
            for (const [name, pattern] of Object.entries(builtIn.SECRETS)) {
                patterns.push({
                    name,
                    pattern: pattern.pattern,
                    score: pattern.score
                });
            }
        }

        return patterns;
    }

    /**
     * Get all active patterns (just the configured custom patterns)
     */
    getAllActivePatterns(): CustomPattern[] {
        return this.getConfiguredPatterns();
    }

    /**
     * Validate a regex pattern
     */
    validatePattern(pattern: string): { valid: boolean; error?: string } {
        try {
            new RegExp(pattern);
            return { valid: true };
        } catch (error: any) {
            return { valid: false, error: error.message };
        }
    }

    /**
     * Add a custom pattern to configuration
     * Automatically adds the pattern name to entities list for detection
     */
    async addPattern(name: string, pattern: string, score?: number, description?: string): Promise<void> {
        const validation = this.validatePattern(pattern);
        if (!validation.valid) {
            throw new Error(`Invalid regex pattern: ${validation.error}`);
        }

        const config = vscode.workspace.getConfiguration('piiMasking');
        const current = config.get<CustomPattern[]>('customPatterns', []);

        // Check if pattern already exists
        const exists = current.find(p => p.name === name);
        if (exists) {
            throw new Error(`Pattern '${name}' already exists`);
        }

        // Add the pattern
        current.push({ name, pattern, score: score || 0.85, description });
        await config.update('customPatterns', current, vscode.ConfigurationTarget.Global);

        // Automatically add pattern name to entities list
        await this.addPatternToEntities(name);
    }

    /**
     * Update an existing pattern
     */
    async updatePattern(name: string, pattern: string, score?: number, description?: string): Promise<void> {
        const validation = this.validatePattern(pattern);
        if (!validation.valid) {
            throw new Error(`Invalid regex pattern: ${validation.error}`);
        }

        const config = vscode.workspace.getConfiguration('piiMasking');
        const current = config.get<CustomPattern[]>('customPatterns', []);

        const index = current.findIndex(p => p.name === name);
        if (index === -1) {
            throw new Error(`Pattern '${name}' not found`);
        }

        current[index] = { name, pattern, score: score || 0.85, description };
        await config.update('customPatterns', current, vscode.ConfigurationTarget.Global);
    }

    /**
     * Add pattern name to entities list for detection
     */
    async addPatternToEntities(name: string): Promise<void> {
        const config = vscode.workspace.getConfiguration('piiMasking');
        const entities = config.get<string[]>('entities', []);

        if (!entities.includes(name)) {
            entities.push(name);
            await config.update('entities', entities, vscode.ConfigurationTarget.Global);
        }
    }

    /**
     * Remove pattern name from entities list
     */
    async removePatternFromEntities(name: string): Promise<void> {
        const config = vscode.workspace.getConfiguration('piiMasking');
        const entities = config.get<string[]>('entities', []);

        const filtered = entities.filter(e => e !== name);
        if (filtered.length !== entities.length) {
            await config.update('entities', filtered, vscode.ConfigurationTarget.Global);
        }
    }

    /**
     * Remove a custom pattern from configuration
     * Also removes from entities list
     */
    async removePattern(name: string): Promise<void> {
        const config = vscode.workspace.getConfiguration('piiMasking');
        const current = config.get<CustomPattern[]>('customPatterns', []);

        const filtered = current.filter(p => p.name !== name);
        await config.update('customPatterns', filtered, vscode.ConfigurationTarget.Global);

        // Also remove from entities list
        await this.removePatternFromEntities(name);
    }

    /**
     * Get available built-in pattern names by category
     */
    getAvailableBuiltInPatterns(): { category: string; patterns: string[] }[] {
        const builtIn = this.loadBuiltInPatterns();
        const result: { category: string; patterns: string[] }[] = [];

        for (const [category, patterns] of Object.entries(builtIn)) {
            if (patterns) {
                result.push({
                    category,
                    patterns: Object.keys(patterns)
                });
            }
        }

        return result;
    }
}
