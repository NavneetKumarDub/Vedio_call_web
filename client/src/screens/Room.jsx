import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useSocket } from '../context/SocketProvider';
import { usePeerConnection } from '../hooks/usePeerConnection';
import { useMediaStream } from '../hooks/useMediaStream';
import EVENTS from '../constants/events';
import VideoTile from '../components/VideoTile';
import MeetingHeader from '../components/MeetingHeader';
import MeetingControls from '../components/MeetingControls';

const RoomPage = () => {
    const socket = useSocket();
    const location = useLocation();
    const { roomId } = useParams();

    const {
        peer,
        createOffer,
        createAnswer,
        setRemoteDescription,
        addIceCandidate,
        addTrack,
        resetPeerConnection,
        remoteStreams,
        connectionState,
        iceConnectionState,
        iceGatheringState,
    } = usePeerConnection();

    const {
        localStream,
        localScreenStream,
        isMicOn,
        isCamOn,
        isScreenSharing,
        mediaError,
        toggleMic,
        toggleCam,
        startScreenShare,
        stopScreenShare,
    } = useMediaStream();

    const remoteSocketIdRef = useRef(null);
    const isMakingOfferRef = useRef(false);
    const remoteScreenStreamIdRef = useRef(null);

    const name = location.state?.name || '';
    const room = location.state?.room || roomId;

    const [remoteSocketId, setRemoteSocketId] = useState(null);
    const [joined, setJoined] = useState(false);
    const [status, setStatus] = useState('Check your camera and microphone before joining.');
    const [candidateStatus, setCandidateStatus] = useState('local 0 / remote 0');
    const [remoteCameraStream, setRemoteCameraStream] = useState(null);
    const [remoteScreenStream, setRemoteScreenStream] = useState(null);

    const mediaConnected = connectionState === 'connected' || iceConnectionState === 'connected' || iceConnectionState === 'completed';

    // Auto update status text when media is connected
    useEffect(() => {
        if (mediaConnected) {
            setStatus('You are connected.');
        }
    }, [mediaConnected]);

    // Sync remoteStreams array to video tile states (Camera = Stream 0, Screen = Stream 1)
    useEffect(() => {
        if (remoteStreams.length > 0) {
            setRemoteCameraStream(remoteStreams[0] || null);
            setRemoteScreenStream(remoteStreams[1] || null);
            setStatus('You are connected.');
        } else {
            setRemoteCameraStream(null);
            setRemoteScreenStream(null);
        }
    }, [remoteStreams]);

    // Join room handler
    const joinRoom = useCallback(() => {
        if (!localStream || !name || !room) return;

        localStream.getTracks().forEach((track) => addTrack(track, localStream));
        setJoined(true);
        setStatus('Waiting for someone else to join this room.');

        socket.emit(EVENTS.ROOM_JOIN, { name, room });
    }, [localStream, name, room, socket, addTrack]);

    // Emit LEAVE_ROOM when leaving page or unmounting room component
    useEffect(() => {
        return () => {
            if (joined && room) {
                socket.emit(EVENTS.LEAVE_ROOM, { room });
            }
        };
    }, [joined, room, socket]);

    // Initiate WebRTC Call
    const startCall = useCallback(async (to) => {
        if (!to || !localStream) return;
        if (isMakingOfferRef.current) return;

        try {
            isMakingOfferRef.current = true;
            localStream.getTracks().forEach((track) => addTrack(track, localStream));

            if (localScreenStream) {
                localScreenStream.getTracks().forEach((track) => addTrack(track, localScreenStream));
                socket.emit(EVENTS.SCREEN_SHARE_STARTED, { to, streamId: localScreenStream.id });
            }
            const offer = await createOffer();
            socket.emit(EVENTS.USER_CALL, { to, offer });
            setStatus('Connecting the call...');
        } catch (error) {
            console.error('Unable to start call:', error);
            setStatus('Could not start the video call.');
        } finally {
            isMakingOfferRef.current = false;
        }
    }, [localStream, localScreenStream, socket, addTrack, createOffer]);

    // Socket Event: Room Joined
    const handleRoomJoined = useCallback(({ users = [] }) => {
        const firstUser = users[0];

        if (!firstUser) {
            setStatus('Waiting for someone else to join this room.');
            return;
        }

        remoteSocketIdRef.current = firstUser.id;
        setRemoteSocketId(firstUser.id);
        setStatus(`${firstUser.userName || 'Someone'} is already here. Starting video...`);
        startCall(firstUser.id);
    }, [startCall]);

    // Socket Event: User Joined
    const handleUserJoined = useCallback(({ id, userName }) => {
        remoteSocketIdRef.current = id;
        setRemoteSocketId(id);
        setStatus(`${userName || 'Someone'} joined. Waiting for their camera...`);
    }, []);

    // Socket Event: User Ready
    const handleUserReady = useCallback(({ from, name: userName }) => {
        remoteSocketIdRef.current = from;
        setRemoteSocketId(from);
        setStatus(`${userName || 'Someone'} is ready. Waiting for their offer...`);
    }, []);

    // Socket Event: Incoming Call (Receive Offer)
    const handleIncomingCall = useCallback(async ({ from, offer, name: callerName }) => {
        remoteSocketIdRef.current = from;
        setRemoteSocketId(from);

        if (localStream) {
            localStream.getTracks().forEach((track) => addTrack(track, localStream));
        }

        try {
            const answer = await createAnswer(offer);
            socket.emit(EVENTS.CALL_ACCEPTED, { to: from, ans: answer });
            setStatus(`Answered ${callerName || 'participant'}. Connecting video...`);
        } catch (error) {
            console.error('Unable to answer call:', error);
            setStatus('Could not answer the video call.');
        }
    }, [localStream, socket, addTrack, createAnswer]);

    // Renegotiate screen share ONLY AFTER initial call is connected and signaling state is stable
    useEffect(() => {
        const to = remoteSocketId;
        if (localScreenStream && peer && mediaConnected && peer.signalingState === 'stable' && to && !isMakingOfferRef.current) {
            const renegotiate = async () => {
                try {
                    isMakingOfferRef.current = true;
                    localScreenStream.getTracks().forEach((track) => addTrack(track, localScreenStream));
                    socket.emit(EVENTS.SCREEN_SHARE_STARTED, { to, streamId: localScreenStream.id });

                    const offer = await createOffer();
                    socket.emit(EVENTS.USER_CALL, { to, offer });
                } catch (err) {
                    console.error('Renegotiation offer error:', err);
                } finally {
                    isMakingOfferRef.current = false;
                }
            };
            renegotiate();
        }
    }, [localScreenStream, peer, mediaConnected, remoteSocketId, socket, addTrack, createOffer]);

    // Socket Event: Call Accepted (Receive Answer)
    const handleCallAccepted = useCallback(async ({ ans }) => {
        try {
            await setRemoteDescription(ans);
            setStatus('Answer received. Waiting for video path...');
        } catch (error) {
            console.error('Unable to accept call answer:', error);
            setStatus('Could not complete the video connection.');
        }
    }, [setRemoteDescription]);

    // Socket Event: ICE Candidate
    const handleIceCandidate = useCallback(async ({ candidate }) => {
        if (candidate) {
            try {
                setCandidateStatus((prev) => {
                    const local = Number(prev.match(/local (\d+)/)?.[1] || 0);
                    const remote = Number(prev.match(/remote (\d+)/)?.[1] || 0) + 1;
                    return `local ${local} / remote ${remote}`;
                });
                await addIceCandidate(candidate);
            } catch (error) {
                console.error('Unable to add ICE candidate:', error);
            }
        }
    }, [addIceCandidate]);

    // Screen Sharing Handler
    const handleScreenShareToggle = useCallback(async () => {
        if (isScreenSharing) {
            stopScreenShare();
            const to = remoteSocketIdRef.current;
            if (to) {
                socket.emit(EVENTS.SCREEN_SHARE_STOPPED, { to });
            }
            return;
        }

        if (!remoteSocketIdRef.current) {
            setStatus('Screen sharing will be available when another person joins.');
            return;
        }

        const screenStream = await startScreenShare(() => {
            const to = remoteSocketIdRef.current;
            if (to) {
                socket.emit(EVENTS.SCREEN_SHARE_STOPPED, { to });
            }
        });

        if (screenStream) {
            const screenTrack = screenStream.getVideoTracks()[0];
            addTrack(screenTrack, screenStream);

            const to = remoteSocketIdRef.current;
            socket.emit(EVENTS.SCREEN_SHARE_STARTED, { to, streamId: screenStream.id });

            if (peer && peer.signalingState === 'stable') {
                try {
                    const offer = await createOffer();
                    socket.emit(EVENTS.USER_CALL, { to, offer });
                } catch (err) {
                    console.error('Error renegotiating screen share offer:', err);
                }
            }
        }
    }, [isScreenSharing, stopScreenShare, startScreenShare, addTrack, peer, createOffer, socket]);

    // Socket Events: Screen Share Remote State
    const handleRemoteScreenStarted = useCallback(({ streamId }) => {
        remoteScreenStreamIdRef.current = streamId;
    }, []);

    const handleRemoteScreenStopped = useCallback(() => {
        remoteScreenStreamIdRef.current = null;
        setRemoteScreenStream(null);
    }, []);

    // Socket Event: User Left
    const handleUserLeft = useCallback(({ name: leftUserName } = {}) => {
        setStatus(`${leftUserName || 'The other participant'} left. Waiting for someone else to join.`);
        setRemoteSocketId(null);
        remoteSocketIdRef.current = null;
        setRemoteCameraStream(null);
        setRemoteScreenStream(null);

        // Reset and instantiate a fresh RTCPeerConnection instance ready for the next call!
        resetPeerConnection();
    }, [resetPeerConnection]);

    const handleError = useCallback(({ message }) => {
        if (message) setStatus(`Error: ${message}`);
    }, []);

    // Setup ICE candidate listener for local connection
    useEffect(() => {
        if (!peer) return;

        peer.onicecandidate = (event) => {
            const to = remoteSocketIdRef.current;
            if (event.candidate && to) {
                setCandidateStatus((prev) => {
                    const local = Number(prev.match(/local (\d+)/)?.[1] || 0) + 1;
                    const remote = Number(prev.match(/remote (\d+)/)?.[1] || 0);
                    return `local ${local} / remote ${remote}`;
                });
                socket.emit(EVENTS.ICE_CANDIDATE, {
                    to,
                    candidate: event.candidate.toJSON(),
                });
            }
        };
    }, [peer, socket]);

    // Bind Socket Listeners
    useEffect(() => {
        socket.on(EVENTS.ROOM_JOINED, handleRoomJoined);
        socket.on(EVENTS.USER_JOINED, handleUserJoined);
        socket.on(EVENTS.USER_READY, handleUserReady);
        socket.on(EVENTS.INCOMING_CALL, handleIncomingCall);
        socket.on(EVENTS.CALL_ACCEPTED_CONFIRM, handleCallAccepted);
        socket.on(EVENTS.ICE_CANDIDATE, handleIceCandidate);
        socket.on(EVENTS.SCREEN_SHARE_STARTED, handleRemoteScreenStarted);
        socket.on(EVENTS.SCREEN_SHARE_STOPPED, handleRemoteScreenStopped);
        socket.on(EVENTS.USER_LEFT, handleUserLeft);
        socket.on(EVENTS.ERROR, handleError);

        return () => {
            socket.off(EVENTS.ROOM_JOINED, handleRoomJoined);
            socket.off(EVENTS.USER_JOINED, handleUserJoined);
            socket.off(EVENTS.USER_READY, handleUserReady);
            socket.off(EVENTS.INCOMING_CALL, handleIncomingCall);
            socket.off(EVENTS.CALL_ACCEPTED_CONFIRM, handleCallAccepted);
            socket.off(EVENTS.ICE_CANDIDATE, handleIceCandidate);
            socket.off(EVENTS.SCREEN_SHARE_STARTED, handleRemoteScreenStarted);
            socket.off(EVENTS.SCREEN_SHARE_STOPPED, handleRemoteScreenStopped);
            socket.off(EVENTS.USER_LEFT, handleUserLeft);
            socket.off(EVENTS.ERROR, handleError);
        };
    }, [socket, handleRoomJoined, handleUserJoined, handleUserReady, handleIncomingCall, handleCallAccepted, handleIceCandidate, handleRemoteScreenStarted, handleRemoteScreenStopped, handleUserLeft, handleError]);

    if (!name) {
        return (
            <main className="empty-room">
                <div>
                    <h1>Choose a name first</h1>
                    <p>Go back to the lobby, enter your name and room ID, then preview your camera.</p>
                    <Link className="primary-button" to="/">Back to lobby</Link>
                </div>
            </main>
        );
    }

    if (!joined) {
        return (
            <main className="preview-page">
                <section className="preview-stage">
                    <VideoTile stream={localStream} label={name} isMuted={true} className="preview-video" />
                    {!localStream && <div className="video-placeholder">Camera preview</div>}
                    <div className="preview-name">{name}</div>
                </section>

                <aside className="preview-sidebar">
                    <p className="eyebrow">Ready to join</p>
                    <h1>{room}</h1>
                    <p>{mediaError || status}</p>

                    <div className="control-row">
                        <button className={`round-button ${!isMicOn ? 'off' : ''}`} onClick={toggleMic} type="button">
                            {isMicOn ? 'Mic' : 'Mute'}
                        </button>
                        <button className={`round-button ${!isCamOn ? 'off' : ''}`} onClick={toggleCam} type="button">
                            {isCamOn ? 'Cam' : 'Off'}
                        </button>
                    </div>

                    <button className="primary-button" onClick={joinRoom} disabled={!localStream || !!mediaError} type="button">
                        Join now
                    </button>
                </aside>
            </main>
        );
    }

    const iceStatusString = `${iceConnectionState} / ${connectionState} / gather ${iceGatheringState}`;

    return (
        <main className="meeting-page">
            <MeetingHeader
                room={room}
                status={status}
                iceStatus={iceStatusString}
                candidateStatus={candidateStatus}
                mediaConnected={mediaConnected}
                remoteSocketId={remoteSocketId}
            />

            <section className="meeting-grid">
                <VideoTile stream={localStream} label={name} isMuted={true} />

                {localScreenStream && (
                    <VideoTile stream={localScreenStream} label="Your screen" isMuted={true} className="screen-tile" />
                )}

                {remoteCameraStream ? (
                    <VideoTile stream={remoteCameraStream} label="Participant" isMuted={false} />
                ) : (
                    <article className="video-tile waiting-tile">
                        <div>
                            <span>Waiting</span>
                            <p>Share this room ID with someone to start the call.</p>
                        </div>
                    </article>
                )}

                {remoteScreenStream && (
                    <VideoTile stream={remoteScreenStream} label="Participant screen" isMuted={false} className="screen-tile" />
                )}
            </section>

            <MeetingControls
                isMicOn={isMicOn}
                isCamOn={isCamOn}
                isScreenSharing={isScreenSharing}
                onToggleMic={toggleMic}
                onToggleCamera={toggleCam}
                onScreenShare={handleScreenShareToggle}
            />
        </main>
    );
};

export default RoomPage;
