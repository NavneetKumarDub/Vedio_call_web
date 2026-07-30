const parseUrlList = (value) => {
    if(!value) return [];

    return value
        .split(',')
        .map((url) => url.trim())
        .filter(Boolean);
};

class PeerService{
    constructor(){
        this.pendingCandidates = [];
        this.createPeer();
    }

    createPeer(){
        const turnUrls = parseUrlList(process.env.REACT_APP_TURN_URLS);
        const turnUsername = process.env.REACT_APP_TURN_USERNAME;
        const turnCredential = process.env.REACT_APP_TURN_CREDENTIAL;
        const configuredTurn = turnUrls.length && turnUsername && turnCredential
            ? {
                urls: turnUrls,
                username: turnUsername,
                credential: turnCredential
            }
            : null;
        const iceTransportPolicy = process.env.REACT_APP_ICE_TRANSPORT_POLICY || "all";

        const iceServers = [
            {urls: "stun:stun.l.google.com:19302"},
            {urls: "stun:stun1.l.google.com:19302"},
            {urls: "stun:global.stun.twilio.com:3478"},
        ];

        iceServers.push(configuredTurn || {
            urls: [
                "turn:openrelay.metered.ca:80",
                "turn:openrelay.metered.ca:443",
                "turn:openrelay.metered.ca:443?transport=tcp",
                "turns:openrelay.metered.ca:443?transport=tcp"
            ],
            username: "openrelayproject",
            credential: "openrelayproject"
        });

        this.peer = new RTCPeerConnection({
            iceServers,
            iceTransportPolicy,
            iceCandidatePoolSize: 10,
        });

        return this.peer;
    }

    resetPeer(){
        if(this.peer){
            this.peer.close();
        }
        this.pendingCandidates = [];
        return this.createPeer();
    }

    async flushPendingCandidates(){
        if(!this.peer?.remoteDescription) return;

        const candidates = [...this.pendingCandidates];
        this.pendingCandidates = [];

        for(const candidate of candidates){
            await this.peer.addIceCandidate(candidate);
        }
    }

    async waitForIceGatheringComplete(timeoutMs = 7000){
        if(!this.peer || this.peer.iceGatheringState === "complete") return;

        await new Promise((resolve) => {
            const finish = () => {
                clearTimeout(timeout);
                this.peer?.removeEventListener("icegatheringstatechange", checkState);
                resolve();
            };

            const checkState = () => {
                if(this.peer?.iceGatheringState === "complete"){
                    finish();
                }
            };

            const timeout = setTimeout(finish, timeoutMs);
            this.peer.addEventListener("icegatheringstatechange", checkState);
        });
    }

    async getAnswer(offer){
        if(this.peer){
            await this.peer.setRemoteDescription(new RTCSessionDescription(offer));
            await this.flushPendingCandidates();
            const ans = await this.peer.createAnswer();
            await this.peer.setLocalDescription(new RTCSessionDescription(ans));
            await this.waitForIceGatheringComplete();
            return this.peer.localDescription;
        }
    }

    async setLocalDescription(ans) {
        if(this.peer){
            await this.peer.setRemoteDescription(new RTCSessionDescription(ans));
            await this.flushPendingCandidates();
        }
    }

    async getOffer(){
        if(this.peer){
            const offer = await this.peer.createOffer();
            await this.peer.setLocalDescription(new RTCSessionDescription(offer));
            await this.waitForIceGatheringComplete();
            return this.peer.localDescription;
        }
    }

    addTrack(stream){
        if(!this.peer || !stream) return;

        const senders = this.peer.getSenders();
        stream.getTracks().forEach((track) => {
            const alreadyExists = senders.find(
                (sender) => sender.track && sender.track.id === track.id
            );

            if(!alreadyExists){
                this.peer.addTrack(track,stream);
            }
        })
    }

    removeTrack(track){
        if(!this.peer || !track) return;

        const sender = this.peer.getSenders().find(
            (currentSender) => currentSender.track === track
        );

        if(sender){
            this.peer.removeTrack(sender);
        }
    }

    async addIceCandidate(candidate){
        if(!this.peer || !candidate) return;

        const iceCandidate = new RTCIceCandidate(candidate);

        if(!this.peer.remoteDescription){
            this.pendingCandidates.push(iceCandidate);
            return;
        }

        await this.peer.addIceCandidate(iceCandidate);
    }
}

export default new PeerService();
