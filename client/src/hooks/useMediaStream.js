import { useState, useEffect, useRef, useCallback } from 'react';

export const useMediaStream = () => {
    const [localStream, setLocalStream] = useState(null);
    const [localScreenStream, setLocalScreenStream] = useState(null);
    const [isMicOn, setIsMicOn] = useState(true);
    const [isCamOn, setIsCamOn] = useState(true);
    const [isScreenSharing, setIsScreenSharing] = useState(false);
    const [mediaError, setMediaError] = useState('');

    const localStreamRef = useRef(null);

    // Initialize local camera and microphone
    const startCamera = useCallback(async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                    frameRate: { ideal: 30 }
                },
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                }
            });

            localStreamRef.current = stream;
            setLocalStream(stream);
            setMediaError('');
            return stream;
        } catch (error) {
            console.error('Camera/microphone access error:', error);
            setMediaError('Camera or microphone permission is needed to join this room.');
            return null;
        }
    }, []);

    useEffect(() => {
        startCamera();

        return () => {
            localStreamRef.current?.getTracks().forEach((track) => track.stop());
        };
    }, [startCamera]);

    // Toggle Microphone (Mute / Unmute)
    const toggleMic = useCallback(() => {
        const stream = localStreamRef.current;
        if (!stream) return;

        const track = stream.getAudioTracks()[0];
        if (track) {
            track.enabled = !track.enabled;
            setIsMicOn(track.enabled);
        }
    }, []);

    // Toggle Camera (On / Off)
    const toggleCam = useCallback(() => {
        const stream = localStreamRef.current;
        if (!stream) return;

        const track = stream.getVideoTracks()[0];
        if (track) {
            track.enabled = !track.enabled;
            setIsCamOn(track.enabled);
        }
    }, []);

    // Start Screen Sharing
    const startScreenShare = useCallback(async (onEndedCallback) => {
         if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
            setMediaError('Screen sharing is only supported on Desktop browsers (Chrome, Edge, Firefox, Mac Safari).');
            return null;
        }
        try {
            const screenStream = await navigator.mediaDevices.getDisplayMedia({
                video: true,
                audio: false
            });

            const screenTrack = screenStream.getVideoTracks()[0];
            setLocalScreenStream(screenStream);
            setIsScreenSharing(true);

            screenTrack.onended = () => {
                screenStream.getTracks().forEach((track) => track.stop());
                setLocalScreenStream(null);
                setIsScreenSharing(false);
                if (onEndedCallback) onEndedCallback();
            };

            return screenStream;
        } catch (error) {
            console.warn('Screen sharing cancelled or failed:', error);
            return null;
        }
    }, []);

    // Stop Screen Sharing
    const stopScreenShare = useCallback(() => {
        if (localScreenStream) {
            localScreenStream.getTracks().forEach((track) => track.stop());
            setLocalScreenStream(null);
            setIsScreenSharing(false);
        }
    }, [localScreenStream]);

    // Cleanup all active streams
    const stopAllTracks = useCallback(() => {
        localStreamRef.current?.getTracks().forEach((track) => track.stop());
        localScreenStream?.getTracks().forEach((track) => track.stop());
        setLocalStream(null);
        setLocalScreenStream(null);
    }, [localScreenStream]);

    return {
        localStream,
        localScreenStream,
        isMicOn,
        isCamOn,
        isScreenSharing,
        mediaError,
        startCamera,
        toggleMic,
        toggleCam,
        startScreenShare,
        stopScreenShare,
        stopAllTracks,
    };
};
