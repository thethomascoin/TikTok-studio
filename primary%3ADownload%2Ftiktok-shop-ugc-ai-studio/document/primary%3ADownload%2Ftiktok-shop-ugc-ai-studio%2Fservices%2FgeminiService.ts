
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { Scene } from "../types";

export class GeminiService {
  private getAI() {
    // Always use the pre-configured environment key as a hard requirement
    return new GoogleGenAI({ apiKey: process.env.API_KEY });
  }

  private async callWithRetry<T>(fn: () => Promise<T>, retries = 3): Promise<T> {
    for (let i = 0; i < retries; i++) {
      try {
        return await fn();
      } catch (err: any) {
        console.error("Engine Error:", err);
        const msg = err?.message || JSON.stringify(err);
        
        const isRetryable = msg.includes("500") || msg.includes("xhr error") || msg.includes("code: 6") || msg.includes("UNKNOWN") || msg.includes("429");
        
        if (isRetryable && i < retries - 1) {
          const delay = Math.pow(2, i) * 1500;
          await new Promise(r => setTimeout(r, delay));
          continue;
        }
        throw err;
      }
    }
    throw new Error("Target engine unavailable. Please retry shortly.");
  }

  private decodeBase64(base64: string): Uint8Array {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes;
  }

  private async decodePCM(
    data: Uint8Array,
    ctx: AudioContext,
    sampleRate: number = 24000,
    numChannels: number = 1
  ): Promise<AudioBuffer> {
    const dataInt16 = new Int16Array(data.buffer);
    const frameCount = dataInt16.length / numChannels;
    const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

    for (let channel = 0; channel < numChannels; channel++) {
      const channelData = buffer.getChannelData(channel);
      for (let i = 0; i < frameCount; i++) {
        channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
      }
    }
    return buffer;
  }

  async generateScript(topic: string, screenshot?: { data: string, mimeType: string }): Promise<{ scenes: Partial<Scene>[], productInfo: string }> {
    return this.callWithRetry(async () => {
      const ai = this.getAI();
      
      const parts: any[] = [
        { text: `RESEARCH PROTOCOL: Analyze "${topic}". 
                  If image data is provided, extract exact hardware specifications (colors, materials, layout).
                  Generate a 3-scene UGC script for TikTok Shop conversion.` }
      ];

      if (screenshot) {
        parts.push({
          inlineData: {
            data: screenshot.data,
            mimeType: screenshot.mimeType
          }
        });
      }

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview", // High-limit efficient model
        contents: { parts },
        config: {
          systemInstruction: "You are an automated hardware analyst. Output valid JSON only. Describe physical product attributes accurately based on provided sources.",
          responseMimeType: "application/json",
          tools: [{ googleSearch: {} }],
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              productInfo: { type: Type.STRING },
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    text: { type: Type.STRING },
                    visualPrompt: { type: Type.STRING },
                    motionType: { type: Type.STRING, enum: ['zoom-in', 'zoom-out', 'pan-left', 'pan-right'] }
                  },
                  required: ["text", "visualPrompt", "motionType"]
                }
              }
            }
          }
        }
      });

      const data = JSON.parse(response.text || "{}");
      return { 
        productInfo: data.productInfo || "Standard Hardware Device",
        scenes: data.scenes || []
      };
    });
  }

  async generateImage(prompt: string, productInfo: string): Promise<string> {
    return this.callWithRetry(async () => {
      const ai = this.getAI();
      const finalPrompt = `Professional commercial product shot. DEVICE: ${productInfo}. SCENE: ${prompt}. Cinematic lighting, 9:16 portrait.`;
      
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: [{ parts: [{ text: finalPrompt }] }],
        config: {
          imageConfig: { aspectRatio: "9:16" }
        }
      });

      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) {
          return `data:image/png;base64,${part.inlineData.data}`;
        }
      }
      throw new Error("Visual generation failed.");
    });
  }

  async generateTTS(text: string, audioCtx: AudioContext): Promise<AudioBuffer> {
    return this.callWithRetry(async () => {
      const ai = this.getAI();
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: `Social media reviewer: ${text}` }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) throw new Error("Audio synthesis failed.");
      return await this.decodePCM(this.decodeBase64(base64Audio), audioCtx);
    });
  }
}
