
/* tslint:disable */
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {GoogleGenAI, LiveServerMessage, Modality} from '@google/genai';
import {LitElement, css, html} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {createBlob, decode, decodeAudioData} from './utils';
import './visual-3d';

@customElement('gdm-live-audio')
export class GdmLiveAudio extends LitElement {
  @state() isRecording = false;
  @state() hasPermission = false;
  @state() status = '';
  @state() error = '';

  private sessionPromise: Promise<any> | null = null;
  private inputAudioContext = new (window.AudioContext ||
    (window as any).webkitAudioContext)({sampleRate: 16000});
  private outputAudioContext = new (window.AudioContext ||
    (window as any).webkitAudioContext)({sampleRate: 24000});
  @state() inputNode = this.inputAudioContext.createGain();
  @state() outputNode = this.outputAudioContext.createGain();
  private nextStartTime = 0;
  private mediaStream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private scriptProcessorNode: ScriptProcessorNode | null = null;
  private sources = new Set<AudioBufferSourceNode>();

  static styles = css`
    :host {
      display: block;
      width: 100vw;
      height: 100vh;
      overflow: hidden;
      background: #dceeff;
      font-family: 'Times New Roman', Times, serif, 'Inter', system-ui;
    }

    /* Majestic Header inspired by traditional Vietnamese Party / State Portals */
    .portal-banner {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      z-index: 40;
      background: linear-gradient(135deg, #a81c1c 0%, #cc2626 40%, #d82929 70%, #901616 100%);
      border-bottom: 4px solid #ffca28;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.35);
      padding: 10px 24px;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
    }

    .national-slogan-strip {
      width: 100%;
      background: rgba(0, 0, 0, 0.25);
      border-radius: 4px;
      margin-bottom: 6px;
      padding: 4px 0;
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 15px;
      color: #fffb14;
      font-size: 13px;
      letter-spacing: 0.15em;
      font-weight: bold;
      text-transform: uppercase;
      text-shadow: 0 1px 3px rgba(0,0,0,0.8);
      border-bottom: 1px solid rgba(255, 251, 20, 0.2);
    }

    .star-icon {
      color: #fffb14;
      animation: pulse-gold 3s infinite ease-in-out;
      font-size: 16px;
    }

    .portal-main-title {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 15px;
      margin-top: 2px;
    }

    .national-crest-container {
      width: 50px;
      height: 50px;
      background: radial-gradient(circle, #ffe082 0%, #ffc107 40%, #ff8f00 100%);
      border: 3px double #d32f2f;
      border-radius: 50%;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4), inset 0 0 10px rgba(255,255,255,0.7);
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
    }

    .national-crest-container::before {
      content: '';
      position: absolute;
      width: 44px;
      height: 44px;
      border: 1px dashed #d32f2f;
      border-radius: 50%;
    }

    .crest-star {
      width: 25px;
      height: 25px;
      fill: #e53935;
      filter: drop-shadow(0px 1px 2px rgba(0,0,0,0.5));
    }

    .portal-text-wrapper {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      text-align: left;
    }

    .portal-top-title {
      font-size: 17px;
      font-weight: bold;
      color: #ffffff;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.9);
    }

    .portal-bottom-title {
      font-family: 'Times New Roman', Times, serif;
      font-size: 24px;
      font-weight: 800;
      color: #fff176;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      text-shadow: 0 2px 4px rgba(0, 0, 0, 0.9), 0 0 15px rgba(255, 235, 59, 0.4);
      margin-top: 1px;
    }

    /* Traditional Decorative Frame at the bottom */
    .portal-footer-frame {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      z-index: 30;
      background: linear-gradient(0deg, #0e2b4d 0%, rgba(14, 43, 77, 0.8) 70%, rgba(14, 43, 77, 0) 100%);
      border-top: 1px solid rgba(255, 255, 255, 0.1);
      padding: 20px 24px 24px 24px;
      display: flex;
      flex-direction: column;
      align-items: center;
    }

    #status {
      position: relative;
      margin-bottom: 20px;
      z-index: 10;
      text-align: center;
      color: #ffffff;
      font-family: 'Inter', system-ui, sans-serif;
      font-size: 14px;
      letter-spacing: 0.03em;
      font-weight: 700;
      padding: 10px 24px;
      background: rgba(14, 43, 77, 0.85);
      border: 1px solid #ffd54f;
      border-radius: 30px;
      box-shadow: 0 4px 15px rgba(0, 0, 0, 0.3), 0 0 10px rgba(255, 213, 79, 0.2);
      text-shadow: 0 1px 2px rgba(0,0,0,0.8);
      max-width: 80%;
    }

    .header-badge {
      position: absolute;
      top: 120px;
      right: 30px;
      z-index: 20;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 16px;
      background: rgba(255, 255, 255, 0.92);
      border: 1px solid #cc2626;
      border-radius: 4px;
      color: #cc2626;
      font-family: 'Inter', system-ui, sans-serif;
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    }

    .badge-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #f44336;
      box-shadow: 0 0 8px #f44336;
    }

    .badge-dot.granted {
      background: #4caf50;
      box-shadow: 0 0 8px #4caf50;
    }

    .controls {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 24px;
      z-index: 35;

      button {
        outline: none;
        border: 2px solid #ffd54f;
        color: #ac1b1b;
        border-radius: 50%;
        background: linear-gradient(135deg, #ffffff 0%, #fffde7 100%);
        width: 72px;
        height: 72px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
        padding: 0;
        margin: 0;
        box-shadow: 0 4px 18px rgba(0, 0, 0, 0.3), inset 0 2px 5px rgba(255,255,255,0.8);

        &:hover:not([disabled]) {
          background: linear-gradient(135deg, #ffe082 0%, #ffb300 100%);
          color: #ffffff;
          border-color: #ffffff;
          transform: translateY(-4px) scale(1.05);
          box-shadow: 0 8px 25px rgba(255, 179, 0, 0.5);
        }

        &:active:not([disabled]) {
          transform: translateY(1px) scale(0.96);
        }

        svg {
          width: 34px;
          height: 34px;
          filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.1));
        }
      }

      button[disabled] {
        opacity: 0.4;
        cursor: not-allowed;
        background: #f5f5f5;
        border-color: #cccccc;
        color: #888888;
      }

      .btn-permission {
        background: linear-gradient(135deg, #ffb300 0%, #ff8f00 100%);
        border: 2px solid #ffffff;
        color: #ffffff;
        width: auto;
        padding: 0 28px;
        border-radius: 36px;
        font-size: 14px;
        font-weight: 700;
        text-transform: uppercase;
        display: flex;
        gap: 10px;
        animation: pulse-gold 2s infinite;
        box-shadow: 0 6px 20px rgba(255, 143, 0, 0.4);
      }

      .btn-permission.granted {
        background: linear-gradient(135deg, #4caf50 0%, #388e3c 100%);
        border-color: #ffffff;
        color: #ffffff;
        animation: none;
        box-shadow: 0 6px 15px rgba(56, 142, 60, 0.3);
      }

      @keyframes pulse-gold {
        0% { box-shadow: 0 0 0 0 rgba(255, 179, 0, 0.6); }
        70% { box-shadow: 0 0 0 15px rgba(255, 179, 0, 0); }
        100% { box-shadow: 0 0 0 0 rgba(255, 179, 0, 0); }
      }
    }

    /* Watermark background bronze drum styling for visual interest */
    .portal-watermark {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 85vh;
      height: 85vh;
      border: 2px dashed rgba(183, 28, 28, 0.08);
      border-radius: 50%;
      pointer-events: none;
      z-index: 1;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    
    .portal-watermark::before {
      content: '★';
      font-size: 48px;
      color: rgba(183, 28, 28, 0.06);
    }
  `;

  constructor() {
    super();
    this.initAudio();
    this.checkPermission();
    window.addEventListener('focus', () => this.checkPermission());
  }

  private initAudio() {
    this.nextStartTime = this.outputAudioContext.currentTime;
    this.outputNode.connect(this.outputAudioContext.destination);
    this.initSession();
  }

  private async checkPermission() {
    try {
      if (navigator.permissions && (navigator.permissions as any).query) {
        const result = await navigator.permissions.query({ name: 'microphone' as any });
        this.hasPermission = result.state === 'granted';
        result.onchange = () => {
          this.hasPermission = result.state === 'granted';
        };
      }
    } catch (e) {
      console.warn('Permissions API query not supported, falling back to state detection.');
    }
  }

  private async requestPermission() {
    try {
      this.updateStatus('Đang xác minh thiết bị thu âm...');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      this.hasPermission = true;
      this.updateStatus('Thiết bị thu âm đã sẵn sàng');
      // Auto-start session connection if it failed previously due to key/permissions
      if (!this.sessionPromise) this.initSession();
    } catch (err) {
      console.error('Permission denied', err);
      this.updateError('Quyền truy cập micro bị từ chối. Vui lòng cấp quyền trong cài đặt trình duyệt.');
    }
  }

  private async initSession() {
    const model = 'gemini-2.5-flash-native-audio-preview-12-2025';
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

    try {
      this.sessionPromise = ai.live.connect({
        model: model,
        callbacks: {
          onopen: () => {
            this.updateStatus('Cổng Tri Thức Trực Tuyến Đã Mở. Hãy hỏi tôi bất cứ điều gì!');
          },
          onmessage: async (message: LiveServerMessage) => {
            const base64EncodedAudioString =
              message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;

            if (base64EncodedAudioString) {
              this.nextStartTime = Math.max(
                this.nextStartTime,
                this.outputAudioContext.currentTime,
              );

              const audioBuffer = await decodeAudioData(
                decode(base64EncodedAudioString),
                this.outputAudioContext,
                24000,
                1,
              );
              const source = this.outputAudioContext.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(this.outputNode);
              source.addEventListener('ended', () => {
                this.sources.delete(source);
              });

              source.start(this.nextStartTime);
              this.nextStartTime = this.nextStartTime + audioBuffer.duration;
              this.sources.add(source);
            }

            const interrupted = message.serverContent?.interrupted;
            if (interrupted) {
              for (const source of this.sources.values()) {
                source.stop();
                this.sources.delete(source);
              }
              this.nextStartTime = 0;
            }
          },
          onerror: (e: ErrorEvent) => {
            this.updateError('Lỗi luồng dữ liệu: ' + e.message);
          },
          onclose: (e: CloseEvent) => {
            this.updateStatus('Phiên kết nối của cổng tri thức đã tắt');
          },
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {prebuiltVoiceConfig: {voiceName: 'Orus'}},
          },
        },
      });
      await this.sessionPromise;
    } catch (e) {
      console.error('Failed to init session', e);
      this.updateError('Lỗi kết nối cổng tri thức.');
    }
  }

  private updateStatus(msg: string) {
    this.status = msg;
    this.error = '';
  }

  private updateError(msg: string) {
    this.error = msg;
  }

  private async startRecording() {
    if (this.isRecording) return;
    
    // Explicitly check for permission before starting
    if (!this.hasPermission) {
      await this.requestPermission();
      if (!this.hasPermission) return;
    }

    this.inputAudioContext.resume();

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false,
      });

      this.sourceNode = this.inputAudioContext.createMediaStreamSource(
        this.mediaStream,
      );
      this.sourceNode.connect(this.inputNode);

      const bufferSize = 4096;
      this.scriptProcessorNode = this.inputAudioContext.createScriptProcessor(
        bufferSize,
        1,
        1,
      );

      this.scriptProcessorNode.onaudioprocess = (audioProcessingEvent) => {
        if (!this.isRecording) return;
        const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
        const pcmBlob = createBlob(inputData);
        if (this.sessionPromise) {
          this.sessionPromise.then((session) => {
            session.sendRealtimeInput({ media: pcmBlob });
          });
        }
      };

      this.sourceNode.connect(this.scriptProcessorNode);
      this.scriptProcessorNode.connect(this.inputAudioContext.destination);

      this.isRecording = true;
      this.updateStatus('Hệ thống đang lắng nghe... Mời Đồng chí phát biểu');
    } catch (err) {
      console.error('Recording error:', err);
      this.updateStatus(`Lỗi thiết bị: ${(err as Error).message}`);
      this.stopRecording();
    }
  }

  private stopRecording() {
    if (!this.isRecording) return;

    this.isRecording = false;

    if (this.scriptProcessorNode) {
      this.scriptProcessorNode.disconnect();
      this.scriptProcessorNode = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }

    this.updateStatus('Đang Chờ... Hãy bấm vào vòng tròn Micro để trò chuyện');
  }

  private async reset() {
    if (this.sessionPromise) {
      const session = await this.sessionPromise;
      session.close();
    }
    this.initSession();
    this.updateStatus('Đã nạp lại Phiên làm việc mới');
  }

  render() {
    return html`
      <!-- Traditional Bronze Drum Star Watermark in the background -->
      <div class="portal-watermark"></div>

      <!-- Majestic Red & Gold National Banner -->
      <div class="portal-banner">
        <div class="national-slogan-strip">
          <span class="star-icon">★</span>
          ĐẢNG CỘNG SẢN VIỆT NAM QUANG VINH MUÔN NĂM
          <span class="star-icon">★</span>
        </div>
        <div class="portal-main-title">
          <div class="national-crest-container" title="Biểu Tượng Vinh Quang">
            <svg class="crest-star" viewBox="0 0 24 24">
              <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
            </svg>
          </div>
          <div class="portal-text-wrapper">
            <span class="portal-top-title">HỆ THỐNG TRÍ TUỆ NHÂN TẠO QUỐC GIA</span>
            <span class="portal-bottom-title">BÁCH KHOA TOÀN THƯ TRỰC TUYẾN</span>
          </div>
        </div>
      </div>

      <!-- Device Access Status Badge -->
      <div class="header-badge">
        <div class="badge-dot ${this.hasPermission ? 'granted' : ''}"></div>
        <span>${this.hasPermission ? 'Micro: ĐÃ MỞ' : 'Micro: ĐÃ KHÓA'}</span>
      </div>

      <!-- Floating Footer Console Frame -->
      <div class="portal-footer-frame">
        <!-- Live Status Screen -->
        <div id="status">
          ${this.error ? html`<span style="color: #ffb74d; font-weight: bold;">⚠️ ${this.error}</span>` : html`✨ ${this.status || 'Đang chuẩn bị kết nối...'}`}
        </div>

        <div class="controls">
          ${!this.hasPermission ? html`
            <button class="btn-permission" @click=${this.requestPermission}>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960" fill="currentColor">
                <path d="M480-400q-50 0-85-35t-35-85v-240q0-50 35-85t85-35q50 0 85 35t35 85v240q0 50-35 85t-85 35Zm0-240Zm-40 520v-123q-104-14-172-93t-68-184h80q0 83 58.5 141.5T480-320q83 0 141.5-58.5T680-520h80q0 105-68 184t-172 93v123h-80Zm40-360q17 0 28.5-11.5T520-520v-240q0-17-11.5-28.5T480-800q-17 0-28.5 11.5T440-760v240q0 17 11.5 28.5T480-480Z"/>
              </svg>
              Cấp quyền Micro
            </button>
          ` : html`
            <button class="btn-permission granted" disabled>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960" fill="currentColor">
                <path d="M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z"/>
              </svg>
              Đồng Ý Sử Dụng Micro
            </button>
          `}

          <!-- Reset Session Button -->
          <button
            id="resetButton"
            title="Tải Lại Phiên Trò Chuyện"
            @click=${this.reset}
            ?disabled=${this.isRecording}>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 -960 960 960"
              fill="#ac1b1b">
              <path
                d="M480-160q-134 0-227-93t-93-227q0-134 93-227t227-93q69 0 132 28.5T720-690v-110h80v280H520v-80h168q-32-56-87.5-88T480-720q-100 0-170 70t-70 170q0 100 70 170t170 70q77 0 139-44t87-116h84q-28 106-114 173t-196 67Z" />
            </svg>
          </button>
          
          <!-- Large, Highly Vibrant Floating Microphone Interaction Orb Controls -->
          ${!this.isRecording ? html`
            <button id="startButton" @click=${this.startRecording} title="Bắt Đầu Trò Chuyện" style="border-color: #ff914d; box-shadow: 0 0 25px rgba(255, 145, 77, 0.55); background: linear-gradient(135deg, #ffffff 0%, #ffe082 100%)">
              <svg viewBox="0 0 100 100" fill="#cc2626">
                <circle cx="50" cy="50" r="40" />
              </svg>
            </button>
          ` : html`
            <button id="stopButton" @click=${this.stopRecording} title="Tạm Dừng Trò Chuyện" style="border-color: #f44336; box-shadow: 0 0 30px rgba(244, 67, 54, 0.75); background: linear-gradient(135deg, #ffffff 0%, #ffcdd2 100%)">
              <svg viewBox="0 0 100 100" fill="#f44336">
                <rect x="25" y="25" width="50" height="50" rx="8" />
              </svg>
            </button>
          `}
        </div>
      </div>

      <!-- Real-time Multi-dimensional Sound-Reactive Orb -->
      <gdm-live-audio-visuals-3d
        .inputNode=${this.inputNode}
        .outputNode=${this.outputNode}></gdm-live-audio-visuals-3d>
    `;
  }
}
