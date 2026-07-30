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
    const [remoteStreams, setRemoteStreams] = useState([]);

    // Factory method to instantiate a fresh RTCPeerConnection instance
    const createPeerInstance = useCallback((iceServers) => {
        const peer = new RTCPeerConnection({
            iceServers,
            iceCandidatePoolSize: 10,
        });

        peer.onconnectionstatechange = () => {
            setConnectionState(peer.connectionState);
        };

        peer.oniceconnectionstatechange = () => {
            setIceConnectionState(peer.iceConnectionState);
        };

        peer.onicegatheringstatechange = () => {
            setIceGatheringState(peer.iceGatheringState);
        };

        peer.ontrack = (event) => {
            const [stream] = event.streams;
            if (stream) {
                setRemoteStreams((prev) => {
                    if (prev.some((s) => s.id === stream.id)) return prev;
                    return [...prev, stream];
                });
            }
        };

        return peer;
    }, []);

    // Initialize RTCPeerConnection instance tied to component lifecycle
    useEffect(() => {
        const iceServers = customIceServers || DEFAULT_ICE_SERVERS;
        const peer = createPeerInstance(iceServers);
        peerRef.current = peer;

        return () => {
            peer.close();
            peerRef.current = null;
            pendingCandidatesRef.current = [];
            setRemoteStreams([]);
        };
    }, [customIceServers, createPeerInstance]);

    // Reset peer connection for clean re-joining after participant leaves
    const resetPeerConnection = useCallback(() => {
        if (peerRef.current) {
            peerRef.current.close();
        }
        pendingCandidatesRef.current = [];
        setRemoteStreams([]);
        setConnectionState('new');
        setIceConnectionState('new');
        setIceGatheringState('new');

        const iceServers = customIceServers || DEFAULT_ICE_SERVERS;
        const newPeer = createPeerInstance(iceServers);
        peerRef.current = newPeer;
        return newPeer;
    }, [customIceServers, createPeerInstance]);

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
        if (!peer || peer.signalingState === 'closed') return null;

        const offer = await peer.createOffer(options);
        await peer.setLocalDescription(offer);
        return peer.localDescription;
    }, []);

    // Accept Remote Offer & Generate Local SDP Answer (with SDP Rollback for Offer Glare)
    const createAnswer = useCallback(async (offer) => {
        let peer = peerRef.current;
        if (!peer || peer.signalingState === 'closed') {
            peer = resetPeerConnection();
        }

        // Handle Glare collision (both peers sent offer simultaneously)
        if (peer.signalingState === 'have-local-offer') {
            try {
                await peer.setLocalDescription({ type: 'rollback' });
            } catch (e) {
                peer = resetPeerConnection();
            }
        }

        await peer.setRemoteDescription(new RTCSessionDescription(offer));
        await flushPendingCandidates();

        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        return peer.localDescription;
    }, [flushPendingCandidates, resetPeerConnection]);

    // Set Remote SDP Description (Answer)
    const setRemoteDescription = useCallback(async (description) => {
        const peer = peerRef.current;
        if (!peer || peer.signalingState === 'closed') return;

        // Guard against receiving an answer in an invalid signaling state (e.g. already stable)
        if (description.type === 'answer' && peer.signalingState !== 'have-local-offer') {
            console.warn(`[WebRTC] Safely ignoring answer received in state: ${peer.signalingState}`);
            return;
        }

        await peer.setRemoteDescription(new RTCSessionDescription(description));
        await flushPendingCandidates();
    }, [flushPendingCandidates]);

    // Safely Add or Buffer Incoming ICE Candidate
    const addIceCandidate = useCallback(async (candidateData) => {
        const peer = peerRef.current;
        if (!peer || !candidateData || peer.signalingState === 'closed') return;

        const candidate = new RTCIceCandidate(candidateData);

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

    // Add Local Track
    const addTrack = useCallback((track, stream) => {
        const peer = peerRef.current;
        if (!peer || !track || !stream || peer.signalingState === 'closed') return;

        const senders = peer.getSenders();
        const existingSender = senders.find((s) => s.track && s.track.id === track.id);

        if (!existingSender) {
            peer.addTrack(track, stream);
        }
    }, []);

    // Remove Local Track
    const removeTrack = useCallback((track) => {
        const peer = peerRef.current;
        if (!peer || !track || peer.signalingState === 'closed') return;

        const sender = peer.getSenders().find((s) => s.track === track);
        if (sender) {
            peer.removeTrack(sender);
        }
    }, []);

    return {
        peer: peerRef.current,
        createOffer,
        createAnswer,
        setRemoteDescription,
        addIceCandidate,
        addTrack,
        removeTrack,
        resetPeerConnection,
        remoteStreams,
        connectionState,
        iceConnectionState,
        iceGatheringState,
    };
};
