import * as vscode from 'vscode';
import { spawn } from 'child_process';
import axios, { AxiosInstance } from 'axios';
import { PIIEntity, DetectionResult, AnonymizationResult } from './presidioRunner';

export interface CustomPattern {
    name: string;
    pattern: string;
    score?: number;
}

export class DockerRunner {
    private containerName: string = 'pii-extension-presidio';
    private port: number = 5000;
    private apiUrl: string;
    private client: AxiosInstance;
    private extensionPath: string;

    constructor(extensionPath: string, port?: number) {
        this.extensionPath = extensionPath;
        if (port) {
            this.port = port;
        }
        this.apiUrl = `http://localhost:${this.port}`;
        this.client = axios.create({
            baseURL: this.apiUrl,
            timeout: 30000,
            headers: { 'Content-Type': 'application/json' }
        });
    }

    /**
     * Check if Docker is installed
     */
    async checkDockerInstalled(): Promise<boolean> {
        return new Promise((resolve) => {
            const process = spawn('docker', ['--version']);

            process.on('close', (code) => {
                resolve(code === 0);
            });

            process.on('error', () => {
                resolve(false);
            });
        });
    }

    /**
     * Check if container is running
     */
    async isContainerRunning(): Promise<boolean> {
        return new Promise((resolve) => {
            const process = spawn('docker', ['ps', '--filter', `name=${this.containerName}`, '--format', '{{.Names}}']);

            let output = '';
            process.stdout.on('data', (data) => {
                output += data.toString();
            });

            process.on('close', () => {
                resolve(output.includes(this.containerName));
            });

            process.on('error', () => {
                resolve(false);
            });
        });
    }

    /**
     * Check if API is healthy
     */
    async checkHealth(): Promise<boolean> {
        try {
            const response = await this.client.get('/health');
            return response.data.status === 'healthy';
        } catch (error) {
            return false;
        }
    }

    /**
     * Build Docker image
     */
    async buildImage(): Promise<{ success: boolean; error?: string }> {
        return new Promise((resolve) => {
            const dockerPath = `${this.extensionPath}/docker`;
            const process = spawn('docker', [
                'build',
                '-t',
                'pii-extension-presidio',
                dockerPath
            ]);

            let output = '';
            let errorOutput = '';

            process.stdout.on('data', (data) => {
                output += data.toString();
            });

            process.stderr.on('data', (data) => {
                errorOutput += data.toString();
            });

            process.on('close', (code) => {
                if (code === 0) {
                    resolve({ success: true });
                } else {
                    resolve({
                        success: false,
                        error: `Build failed: ${errorOutput || output}`
                    });
                }
            });

            process.on('error', (err) => {
                resolve({ success: false, error: err.message });
            });
        });
    }

    /**
     * Start Docker container
     */
    async startContainer(): Promise<{ success: boolean; error?: string }> {
        return new Promise((resolve) => {
            const process = spawn('docker', [
                'run',
                '-d',
                '--name', this.containerName,
                '-p', `${this.port}:5000`,
                '--rm',
                'pii-extension-presidio'
            ]);

            let errorOutput = '';

            process.stderr.on('data', (data) => {
                errorOutput += data.toString();
            });

            process.on('close', (code) => {
                if (code === 0) {
                    resolve({ success: true });
                } else {
                    resolve({
                        success: false,
                        error: `Failed to start container: ${errorOutput}`
                    });
                }
            });

            process.on('error', (err) => {
                resolve({ success: false, error: err.message });
            });
        });
    }

    /**
     * Stop Docker container
     */
    async stopContainer(): Promise<void> {
        return new Promise((resolve) => {
            const process = spawn('docker', ['stop', this.containerName]);
            process.on('close', () => resolve());
            process.on('error', () => resolve());
        });
    }

    /**
     * Ensure container is running and healthy
     */
    async ensureRunning(): Promise<{ success: boolean; error?: string }> {
        // Check if already running and healthy
        if (await this.isContainerRunning()) {
            if (await this.checkHealth()) {
                return { success: true };
            }
            // Container running but unhealthy, stop it
            await this.stopContainer();
        }

        // Start container
        const startResult = await this.startContainer();
        if (!startResult.success) {
            return startResult;
        }

        // Wait for health check (max 30 seconds)
        for (let i = 0; i < 30; i++) {
            await new Promise(resolve => setTimeout(resolve, 1000));
            if (await this.checkHealth()) {
                return { success: true };
            }
        }

        return { success: false, error: 'Container started but health check timed out' };
    }

    /**
     * Detect PII using Docker backend
     */
    async detectPII(text: string, entities?: string[], customPatterns?: CustomPattern[]): Promise<DetectionResult> {
        try {
            const response = await this.client.post('/detect', {
                text,
                entities: entities || [],
                language: 'en',
                custom_patterns: customPatterns || []
            });

            return response.data;
        } catch (error: any) {
            return {
                success: false,
                error: `Docker API error: ${error.message}`,
                items_count: 0
            };
        }
    }

    /**
     * Anonymize PII using Docker backend
     */
    async anonymizePII(
        text: string,
        entities?: string[],
        maskingPattern?: string,
        customPatterns?: CustomPattern[]
    ): Promise<AnonymizationResult> {
        try {
            const response = await this.client.post('/anonymize', {
                text,
                entities: entities || [],
                masking_pattern: maskingPattern || 'replace',
                language: 'en',
                custom_patterns: customPatterns || []
            });

            return response.data;
        } catch (error: any) {
            return {
                success: false,
                error: `Docker API error: ${error.message}`,
                items_count: 0
            };
        }
    }
}
