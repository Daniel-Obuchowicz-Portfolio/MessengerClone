import { getSocket } from './socket';

// Free STUN servers for ICE negotiation
const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export class WebRTCManager {
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  public remoteStream: MediaStream | null = null;

  private onRemoteStream: (stream: MediaStream) => void;
  private onCallEnded: () => void;
  private targetUserId: string;

  constructor(opts: {
    targetUserId: string;
    onRemoteStream: (stream: MediaStream) => void;
    onCallEnded: () => void;
  }) {
    this.targetUserId = opts.targetUserId;
    this.onRemoteStream = opts.onRemoteStream;
    this.onCallEnded = opts.onCallEnded;
  }

  // Get user camera/mic stream — falls back gracefully when devices are missing
  async getUserMedia(video: boolean, audio: boolean): Promise<MediaStream> {
    // On plain HTTP (non-localhost) browsers hide mediaDevices for security
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error(
        'Calling requires a secure connection (HTTPS). ' +
        'Open the app via HTTPS or test on localhost.'
      );
    }

    // Try exactly what was requested first
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({ video, audio });
      return this.localStream;
    } catch (err: unknown) {
      const isNotFound =
        err instanceof DOMException &&
        (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError');

      if (!isNotFound) throw err;
    }

    // Video requested but no camera — try audio only
    if (video && audio) {
      try {
        this.localStream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
        return this.localStream;
      } catch {
        // fall through
      }
    }

    // No devices at all — return a silent/blank stream so WebRTC can still negotiate
    const ctx = new AudioContext();
    const dest = ctx.createMediaStreamDestination();
    this.localStream = dest.stream;
    return this.localStream;
  }

  // Create peer connection and attach tracks
  private createPeerConnection(): RTCPeerConnection {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const socket = getSocket();

    // Send ICE candidates to peer
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) {
        socket.emit('ice-candidate', { targetUserId: this.targetUserId, candidate });
      }
    };

    // Receive remote tracks
    pc.ontrack = (event) => {
      if (!this.remoteStream) {
        this.remoteStream = new MediaStream();
        this.onRemoteStream(this.remoteStream);
      }
      this.remoteStream.addTrack(event.track);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        this.onCallEnded();
      }
    };

    // Attach local tracks to peer connection
    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    this.pc = pc;
    return pc;
  }

  // Caller: create and send offer
  async createOffer(): Promise<void> {
    const pc = this.createPeerConnection();
    const socket = getSocket();

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    socket.emit('webrtc-offer', { targetUserId: this.targetUserId, offer });
  }

  // Receiver: handle incoming offer and send answer
  async handleOffer(offer: RTCSessionDescriptionInit): Promise<void> {
    // Ignore duplicate offers
    if (this.pc && this.pc.signalingState !== 'stable' && this.pc.signalingState !== 'closed') return;
    const pc = this.createPeerConnection();
    const socket = getSocket();
    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    socket.emit('webrtc-answer', { targetUserId: this.targetUserId, answer });
  }

  // Caller: handle answer from receiver
  async handleAnswer(answer: RTCSessionDescriptionInit): Promise<void> {
    if (!this.pc) return;
    if (this.pc.signalingState !== 'have-local-offer') return;
    await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
  }

  // Add received ICE candidate
  async addIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (!this.pc) return;
    try {
      await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (err) {
      console.warn('Failed to add ICE candidate:', err);
    }
  }

  // Mute / unmute microphone
  toggleAudio(muted: boolean): void {
    this.localStream?.getAudioTracks().forEach((t) => (t.enabled = !muted));
  }

  // Enable / disable video
  toggleVideo(disabled: boolean): void {
    this.localStream?.getVideoTracks().forEach((t) => (t.enabled = !disabled));
  }

  // Clean up everything
  destroy(): void {
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.pc?.close();
    this.localStream = null;
    this.pc = null;
    this.remoteStream = null;
  }

  getLocalStream(): MediaStream | null {
    return this.localStream;
  }
}
