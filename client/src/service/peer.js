class PeerService {
    constructor() {
        this.pendingCandidates = [];
        this.createPeer();
    }

    // 1. Initialize RTCPeerConnection with STUN and TURN configuration
    createPeer() {
        const iceServers = [
            // STUN Servers (Free Google STUN)
            { urls: "stun:stun.l.google.com:19302" },
            { urls: "stun:stun1.l.google.com:19302" },
            
            // TURN Server Relay (For strict firewalls / 4G / 5G / VPNs)
            {
                urls: [
                    "turn:openrelay.metered.ca:80",
                    "turn:openrelay.metered.ca:443",
                    "turns:openrelay.metered.ca:443?transport=tcp"
                ],
                username: "openrelayproject",
                credential: "openrelayproject"
            }
        ];

        this.peer = new RTCPeerConnection({
            iceServers,
            iceCandidatePoolSize: 10,
        });

        return this.peer;
    }

    // Reset peer connection when re-joining a room or leaving
    resetPeer() {
        if (this.peer) {
            this.peer.close();
        }
        this.pendingCandidates = [];
        return this.createPeer();
    }

    // 2. Attach local camera & microphone tracks
    addTrack(stream) {
        if (!this.peer || !stream){ 
            console.log("Peer connection or stream is not available.");
            return;
        }
        const senders = this.peer.getSenders();

        stream.getTracks().forEach((track) => {
            const alreadyExists = senders.find((s) => s.track && s.track.id === track.id);
            if (!alreadyExists) {
                this.peer.addTrack(track, stream);
            }
        });
    }

    // Remove a track (e.g. stopping screen share)
    removeTrack(track) {
        if (!this.peer || !track) {
            console.log("Peer connection or track is not available.");
            return;
        }
        const sender = this.peer.getSenders().find((s) => s.track === track);
        if (sender) {
            this.peer.removeTrack(sender);
        }
    }

    // 3. Create SDP Offer (Caller)
    async getOffer() {
    if (!this.peer) {
        console.log("Peer connection is not available in get offer.");
        return;}
        const offer = await this.peer.createOffer();
        await this.peer.setLocalDescription(new RTCSessionDescription(offer));
        return this.peer.localDescription;
    }

    // 4. Create SDP Answer (Receiver)
    async getAnswer(offer) {
        if (!this.peer) {
            console.log("Peer connection is not available in get answer.");
            return;
        }
        await this.peer.setRemoteDescription(new RTCSessionDescription(offer));
        await this.flushPendingCandidates();

        const answer = await this.peer.createAnswer();
        await this.peer.setLocalDescription(new RTCSessionDescription(answer));
        return this.peer.localDescription;
    }

    // 5. Complete SDP Handshake (Caller receives Answer)
    async setLocalDescription(answer) {
        if (!this.peer) {
            console.log("Peer connection is not available in set local description.");
            return;
        }
        await this.peer.setRemoteDescription(new RTCSessionDescription(answer));
        await this.flushPendingCandidates();
    }

    // 6. Safely Add or Buffer ICE Candidates
    async addIceCandidate(candidateData) {
        if (!this.peer || !candidateData) {
            console.log("Peer connection or ICE candidate data is not available.");
            return;
        }
        const candidate = new RTCIceCandidate(candidateData);

        if (!this.peer.remoteDescription) {
            this.pendingCandidates.push(candidate);
            return;
        }

        await this.peer.addIceCandidate(candidate);
    }

    // Flush queued ICE candidates after remote SDP description is set
    async flushPendingCandidates() {
        if (!this.peer?.remoteDescription) {
            console.log("Remote SDP description is not available.");
            return;}
        const candidates = [...this.pendingCandidates];
        this.pendingCandidates = [];

        for (const candidate of candidates) {
            try {
                await this.peer.addIceCandidate(candidate);
            } catch (err) {
                console.error("Error adding buffered ICE candidate:", err);
            }
        }
    }
}

export default new PeerService();