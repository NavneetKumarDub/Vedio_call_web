import { useState, useEffect, useRef, useCallback } from 'react';

const DEFAULT_ICE_SERVERS = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:global.stun.twilio.com:3478" },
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

export const usePeerConnection = (customIceServers = null) => {
    const peerRef = useRef(null);
    const pendingCandidatesRef = useRef([]);

    const [connectionState, setConnectionState] = useState('new');
    const [iceConnectionState, setIceConnectionState] = useState('new');
    const [iceGatheringState, setIceGatheringState] = useState('new');
    const [remoteStream, setRemoteStream] = useState(null);

    // Initialize RTCPeerConnection instance tied to component lifecycle
    useEffect(() => {
        const iceServers = customIceServers || DEFAULT_ICE_SERVERS;

        const peer = new RTCPeerConnection({
            iceServers,
            iceCandidatePoolSize: 10,
        });

        peerRef.current = peer;

        // Monitor connection state changes
        peer.onconnectionstatechange = () => {
            setConnectionState(peer.connectionState);
        };

        peer.oniceconnectionstatechange = () => {
            setIceConnectionState(peer.iceConnectionState);
        };

        peer.onicegatheringstatechange = () => {
            setIceGatheringState(peer.iceGatheringState);
        };

        // Listen for incoming remote tracks
        peer.ontrack = (event) => {
            const [stream] = event.streams;
            if (stream) {
                setRemoteStream(stream);
            }
        };

        // Automatic cleanup on unmount or session leave
        return () => {
            peer.close();
            peerRef.current = null;
            pendingCandidatesRef.current = [];
        };
    }, [customIceServers]);

    // Flush buffered ICE candidates after remote SDP description is set
    const flushPendingCandidates = useCallback(async () => {
        const peer = peerRef.current;
        if (!peer || !peer.remoteDescription) return;

        const candidates = [...pendingCandidatesRef.current];
        pendingCandidatesRef.current = [];

        for (const candidate of candidates) {
            try {
                await peer.addIceCandidate(candidate);
            } catch (err) {
                console.error('Error adding buffered ICE candidate:', err);
            }
        }
    }, []);

    // Generate Local SDP Offer
    const createOffer = useCallback(async (options) => {
        const peer = peerRef.current;
        if (!peer) return null;

        const offer = await peer.createOffer(options);
        await peer.setLocalDescription(offer);
        return peer.localDescription;
    }, []);

    // Accept Remote Offer & Generate Local SDP Answer
    const createAnswer = useCallback(async (offer) => {
        const peer = peerRef.current;
        if (!peer) return null;

        await peer.setRemoteDescription(new RTCSessionDescription(offer));
        await flushPendingCandidates();

        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        return peer.localDescription;
    }, [flushPendingCandidates]);

    // Set Remote SDP Description (Answer)
    const setRemoteDescription = useCallback(async (description) => {
        const peer = peerRef.current;
        if (!peer) return;

        await peer.setRemoteDescription(new RTCSessionDescription(description));
        await flushPendingCandidates();
    }, [flushPendingCandidates]);

    // Safely Add or Buffer Incoming ICE Candidate
    const addIceCandidate = useCallback(async (candidateData) => {
        const peer = peerRef.current;
        if (!peer || !candidateData) return;

        const candidate = new RTCIceCandidate(candidateData);

        // Buffer candidate if remote SDP description is not ready yet
        if (!peer.remoteDescription) {
            pendingCandidatesRef.current.push(candidate);
            return;
        }

        try {
            await peer.addIceCandidate(candidate);
        } catch (err) {
            console.error('Error adding ICE candidate:', err);
        }
    }, []);

    // Add Local Track (Audio / Video / Screen)
    const addTrack = useCallback((track, stream) => {
        const peer = peerRef.current;
        if (!peer || !track || !stream) return;

        const senders = peer.getSenders();
        const existingSender = senders.find((s) => s.track && s.track.id === track.id);

        if (!existingSender) {
            peer.addTrack(track, stream);
        }
    }, []);

    // Remove Local Track
    const removeTrack = useCallback((track) => {
        const peer = peerRef.current;
        if (!peer || !track) return;

        const sender = peer.getSenders().find((s) => s.track === track);
        if (sender) {
            peer.removeTrack(sender);
        }
    }, []);

    // Trigger ICE Restart for network reconnection
    const restartIce = useCallback(async () => {
        const peer = peerRef.current;
        if (!peer) return null;

        const offer = await peer.createOffer({ iceRestart: true });
        await peer.setLocalDescription(offer);
        return peer.localDescription;
    }, []);

    return {
        peer: peerRef.current,
        createOffer,
        createAnswer,
        setRemoteDescription,
        addIceCandidate,
        addTrack,
        removeTrack,
        restartIce,
        remoteStream,
        connectionState,
        iceConnectionState,
        iceGatheringState,
    };
};
