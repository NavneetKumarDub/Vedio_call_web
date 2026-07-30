import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useSocket } from '../context/SocketProvider';
import peer from '../service/peer';

const attachStream = (videoRef, stream) => {
    if(videoRef.current && stream && videoRef.current.srcObject !== stream){
        videoRef.current.srcObject = stream;
        videoRef.current.play?.().catch(() => {});
    }
};

const RoomPage = () =>{
    const socket = useSocket();
    const location = useLocation();
    const { roomId } = useParams();

    const previewVideoRef = useRef(null);
    const myVideoRef = useRef(null);
    const localScreenRef = useRef(null);
    const remoteCameraRef = useRef(null);
    const remoteScreenRef = useRef(null);
    const remoteSocketIdRef = useRef(null);
    const previewStreamRef = useRef(null);
    const myStreamRef = useRef(null);
    const remoteCameraStreamRef = useRef(null);
    const remoteScreenStreamIdRef = useRef(null);
    const isMakingOfferRef = useRef(false);

    const name = location.state?.name || '';
    const room = location.state?.room || roomId;

    const [remoteSocketId,setRemoteSocketId] = useState(null);
    const [myStream,setMyStream] = useState(null);
    const [previewStream,setPreviewStream] = useState(null);
    const [localScreenStream,setLocalScreenStream] = useState(null);
    const [remoteCameraStream,setRemoteCameraStream] = useState(null);
    const [remoteScreenStream,setRemoteScreenStream] = useState(null);
    const [joined,setJoined] = useState(false);
    const [isScreenSharing,setIsScreenSharing] = useState(false);
    const [isMicOn,setIsMicOn] = useState(true);
    const [isCamOn,setIsCamOn] = useState(true);
    const [status,setStatus] = useState('Check your camera and microphone before joining.');
    const [iceStatus,setIceStatus] = useState('new');
    const [candidateStatus,setCandidateStatus] = useState('local 0 / remote 0');
    const [mediaError,setMediaError] = useState('');

    const startCamera = useCallback(async()=>{
        try{
            const stream = await navigator.mediaDevices.getUserMedia({
                video:true,
                audio:true
            });
            previewStreamRef.current = stream;
            setPreviewStream(stream);
            setMediaError('');
        }catch(error){
            setMediaError('Camera or microphone permission is needed to join this room.');
        }
    },[]);

    useEffect(() => {
        startCamera();
    },[startCamera]);

    useEffect(() => {
        return () => {
            previewStreamRef.current?.getTracks().forEach((track) => track.stop());
        };
    },[]);

    useEffect(() => {
        attachStream(previewVideoRef, previewStream);
        attachStream(myVideoRef, myStream);
        attachStream(localScreenRef, localScreenStream);
        attachStream(remoteCameraRef, remoteCameraStream);
        attachStream(remoteScreenRef, remoteScreenStream);
    },[previewStream,myStream,localScreenStream,remoteCameraStream,remoteScreenStream]);

    const toggleMic = useCallback(()=>{
        const stream = joined ? myStream : previewStream;
        if(!stream) return;

        const track = stream.getAudioTracks()[0];
        if(track){
            track.enabled = !track.enabled;
            setIsMicOn(track.enabled);
        }
    },[previewStream,myStream,joined]);

    const toggleCamera = useCallback(()=>{
        const stream = joined ? myStream : previewStream;
        if(!stream) return;

        const track = stream.getVideoTracks()[0];
        if(track){
            track.enabled = !track.enabled;
            setIsCamOn(track.enabled);
        }
    },[previewStream,myStream,joined]);

    const joinRoom = useCallback(()=>{
        if(!previewStream || !name || !room) return;

        peer.addTrack(previewStream);
        myStreamRef.current = previewStream;
        setMyStream(previewStream);
        setJoined(true);
        setStatus('Waiting for someone else to join this room.');

        socket.emit('room-join',{
            name,
            room
        });
    },[previewStream,name,room,socket]);

    const startCall = useCallback(async(to) => {
        if(!to || !myStreamRef.current) return;
        if(isMakingOfferRef.current) return;
        if(peer.peer.signalingState !== 'stable') return;

        try{
            isMakingOfferRef.current = true;
            peer.addTrack(myStreamRef.current);
            const offer = await peer.getOffer();
            socket.emit('user-call',{to,offer});
            setStatus('Connecting the call...');
        }catch(error){
            console.error('Unable to start call', error);
            setStatus('Could not start the video call.');
        }finally{
            isMakingOfferRef.current = false;
        }
    },[socket]);

    const handleRoomJoined = useCallback(({users = []})=>{
        const firstUser = users[0];

        if(!firstUser){
            setStatus('Waiting for someone else to join this room.');
            return;
        }

        remoteSocketIdRef.current = firstUser.id;
        setRemoteSocketId(firstUser.id);
        setStatus(`${firstUser.userName || 'Someone'} is already here. Starting video...`);
        startCall(firstUser.id);
    },[startCall]);

    const handleUserJoined = useCallback(async({id,userName})=>{
        remoteSocketIdRef.current = id;
        setRemoteSocketId(id);
        setStatus(`${userName || 'Someone'} joined. Waiting for their camera...`);
    },[]);

    const handleUserReady = useCallback(async({from,name: userName})=>{
        remoteSocketIdRef.current = from;
        setRemoteSocketId(from);
        setStatus(`${userName || 'Someone'} is ready. Waiting for their offer...`);
    },[]);

    const handleIncomingCall = useCallback(async({from,offer,name: callerName})=>{
        remoteSocketIdRef.current = from;
        setRemoteSocketId(from);

        if(myStreamRef.current){
            peer.addTrack(myStreamRef.current);
        }

        try{
            const answer = await peer.getAnswer(offer);
            socket.emit('call-accepted',{to:from,ans:answer});
            setStatus(`Answered ${callerName || 'participant'}. Waiting for video path...`);
        }catch(error){
            console.error('Unable to answer call', error);
            setStatus('Could not answer the video call.');
        }
    },[socket]);

    const handleCallAccepted = useCallback(async({ans})=>{
        try{
            await peer.setLocalDescription(ans);
            setStatus('Answer received. Waiting for video path...');
        }catch(error){
            console.error('Unable to accept call answer', error);
            setStatus('Could not complete the video connection.');
        }
    },[]);

    const handleIceCandidate = useCallback(async({candidate})=>{
        if(candidate){
            try{
                setCandidateStatus((currentStatus) => {
                    const local = Number(currentStatus.match(/local (\d+)/)?.[1] || 0);
                    const remote = Number(currentStatus.match(/remote (\d+)/)?.[1] || 0) + 1;
                    return `local ${local} / remote ${remote}`;
                });
                await peer.addIceCandidate(candidate);
            }catch(error){
                console.error('Unable to add ICE candidate', error);
            }
        }
    },[]);

 const stopScreenShare = useCallback(async(screenStream = localScreenStream)=>{
        if(!screenStream) return;

        const screenTrack = screenStream.getVideoTracks()[0];
        peer.removeTrack(screenTrack);
        screenStream.getTracks().forEach((track) => track.stop());
        setLocalScreenStream(null);
        setIsScreenSharing(false);

        const to = remoteSocketIdRef.current;
        if(to){
            socket.emit('screen-share-stopped',{to});

            if(isMakingOfferRef.current || peer.peer.signalingState !== 'stable') return;
            try{
                isMakingOfferRef.current = true;
                const offer = await peer.getOffer();
                socket.emit('user-call',{to,offer});
            }catch(error){
                console.error('Unable to renegotiate after stopping screen share', error);
            }finally{
                isMakingOfferRef.current = false;
            }
        }
    },[localScreenStream,socket]);

    const handleScreenShare = useCallback(async()=>{
        if(isScreenSharing){
            await stopScreenShare();
            return;
        }

        if(!remoteSocketIdRef.current){
            setStatus('Screen sharing will be available when another person joins.');
            return;
        }

        try{
            const screenStream = await navigator.mediaDevices.getDisplayMedia({
                video:true,
                audio:false
            });
            const screenTrack = screenStream.getVideoTracks()[0];

           peer.addTrack(screenStream);
            setLocalScreenStream(screenStream);
            setIsScreenSharing(true);
            socket.emit('screen-share-started',{
                to:remoteSocketIdRef.current,
                streamId:screenStream.id
            });

            if(!isMakingOfferRef.current && peer.peer.signalingState === 'stable'){
                try{
                    isMakingOfferRef.current = true;
                    const offer = await peer.getOffer();
                    socket.emit('user-call',{
                        to:remoteSocketIdRef.current,
                        offer
                    });
                }finally{
                    isMakingOfferRef.current = false;
                }
            }

            screenTrack.onended = () => {
                stopScreenShare(screenStream);
            };
        }catch(error){
            setStatus('Screen sharing was cancelled.');
        }
    },[isScreenSharing,stopScreenShare,socket]);

    const handleRemoteScreenStarted = useCallback(({streamId})=>{
        remoteScreenStreamIdRef.current = streamId;

        if(remoteCameraStreamRef.current?.id === streamId){
            setRemoteScreenStream(remoteCameraStreamRef.current);
            remoteCameraStreamRef.current = null;
            setRemoteCameraStream(null);
        }
    },[]);

    const handleRemoteScreenStopped = useCallback(()=>{
        remoteScreenStreamIdRef.current = null;
        setRemoteScreenStream(null);
    },[]);

    const handleUserLeft = useCallback(()=>{
        setStatus('The other participant left. Waiting for someone else to join.');
        setRemoteSocketId(null);
        remoteSocketIdRef.current = null;
        remoteCameraStreamRef.current = null;
        remoteScreenStreamIdRef.current = null;
        setRemoteCameraStream(null);
        setRemoteScreenStream(null);
    },[]);

    useEffect(()=>{
        peer.resetPeer();

        const updateIceStatus = () => {
            setIceStatus(`${peer.peer.iceConnectionState} / ${peer.peer.connectionState} / gather ${peer.peer.iceGatheringState}`);
        };
        peer.peer.ontrack = (event) => {
            const [stream] = event.streams;
            if(!stream || event.track.kind !== 'video') return;

            const isScreenStream = stream.id === remoteScreenStreamIdRef.current ||
                (remoteCameraStreamRef.current &&
                 remoteCameraStreamRef.current.id !== stream.id &&
                 stream.getAudioTracks().length === 0);

            if(isScreenStream){
                setRemoteScreenStream(stream);
                event.track.onended = () => setRemoteScreenStream(null);
                event.track.onmute = () => setRemoteScreenStream(null);
            }else{
                remoteCameraStreamRef.current = stream;
                setRemoteCameraStream(stream);
            }

            setStatus('Remote media found. Connecting video path...');
        };

        peer.peer.onconnectionstatechange = () => {
            updateIceStatus();

            if(peer.peer.connectionState === 'connected'){
                setStatus('You are connected.');
            }
            if(['disconnected','failed','closed'].includes(peer.peer.connectionState)){
                setStatus('The other participant left or the connection ended.');
                setRemoteSocketId(null);
                remoteSocketIdRef.current = null;
                remoteCameraStreamRef.current = null;
                remoteScreenStreamIdRef.current = null;
                setRemoteCameraStream(null);
                setRemoteScreenStream(null);
            }
        };

        peer.peer.oniceconnectionstatechange = () => {
            updateIceStatus();

            if(peer.peer.iceConnectionState === 'checking'){
                setStatus('Finding the best video path...');
            }

            if(peer.peer.iceConnectionState === 'connected' || peer.peer.iceConnectionState === 'completed'){
                setStatus('You are connected.');
            }

            if(peer.peer.iceConnectionState === 'failed'){
                setStatus('Video connection failed. A TURN server may be required for these networks.');
            }
        };

        peer.peer.onicegatheringstatechange = updateIceStatus;
    },[]);

    useEffect(()=>{
        peer.peer.onicecandidate = (event) =>{
            const to = remoteSocketIdRef.current;
            if(event.candidate && to){
                setCandidateStatus((currentStatus) => {
                    const local = Number(currentStatus.match(/local (\d+)/)?.[1] || 0) + 1;
                    const remote = Number(currentStatus.match(/remote (\d+)/)?.[1] || 0);
                    return `local ${local} / remote ${remote}`;
                });
                socket.emit('ice-candidate',{
                    to,
                    candidate:event.candidate.toJSON()
                });
            }
        };
    },[socket]);

    useEffect(()=>{
        const handleConnect = () => {
            if(joined && !remoteSocketIdRef.current){
                setStatus('Waiting for someone else to join this room.');
            }
        };

        const handleConnectError = () => {
            setStatus('Unable to reach the signaling server. Check the backend tunnel URL.');
        };

        const handleDisconnect = () => {
            setStatus('Signaling disconnected. Trying to reconnect...');
        };

        socket.on('connect',handleConnect);
        socket.on('connect_error',handleConnectError);
        socket.on('disconnect',handleDisconnect);
        socket.on('room-joined',handleRoomJoined);
        socket.on('user-joined',handleUserJoined);
        socket.on('user-ready',handleUserReady);
        socket.on('incoming-call',handleIncomingCall);
        socket.on('call-accepted',handleCallAccepted);
        socket.on('ice-candidate',handleIceCandidate);
        socket.on('screen-share-started',handleRemoteScreenStarted);
        socket.on('screen-share-stopped',handleRemoteScreenStopped);
        socket.on('user-left',handleUserLeft);

        return ()=>{
            socket.off('connect',handleConnect);
            socket.off('connect_error',handleConnectError);
            socket.off('disconnect',handleDisconnect);
            socket.off('room-joined',handleRoomJoined);
            socket.off('user-joined',handleUserJoined);
            socket.off('user-ready',handleUserReady);
            socket.off('incoming-call',handleIncomingCall);
            socket.off('call-accepted',handleCallAccepted);
            socket.off('ice-candidate',handleIceCandidate);
            socket.off('screen-share-started',handleRemoteScreenStarted);
            socket.off('screen-share-stopped',handleRemoteScreenStopped);
            socket.off('user-left',handleUserLeft);
        };
    },[socket,joined,handleIceCandidate,handleRoomJoined,handleUserJoined,handleUserReady,handleIncomingCall,handleCallAccepted,handleRemoteScreenStarted,handleRemoteScreenStopped,handleUserLeft]);

    if(!name){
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
                    <video className="preview-video" ref={previewVideoRef} autoPlay playsInline muted />
                    {!previewStream && <div className="video-placeholder">Camera preview</div>}
                    <div className="preview-name">{name}</div>
                </section>

                <aside className="preview-sidebar">
                    <p className="eyebrow">Ready to join</p>
                    <h1>{room}</h1>
                    <p>{mediaError || status}</p>

                    <div className="control-row">
                        <button className={`round-button ${!isMicOn ? 'off' : ''}`} onClick={toggleMic} type="button" aria-label="Toggle microphone">
                            {isMicOn ? 'Mic' : 'Mute'}
                        </button>
                        <button className={`round-button ${!isCamOn ? 'off' : ''}`} onClick={toggleCamera} type="button" aria-label="Toggle camera">
                            {isCamOn ? 'Cam' : 'Off'}
                        </button>
                    </div>

                    <button className="primary-button" onClick={joinRoom} disabled={!previewStream || !!mediaError} type="button">
                        Join now
                    </button>
                </aside>
            </main>
        );
    }

    const mediaConnected = iceStatus.includes('connected') || iceStatus.includes('completed');
    const connectionLabel = mediaConnected ? 'Connected' : remoteSocketId ? 'Signaling' : 'Waiting';

    return (
        <main className="meeting-page">
            <header className="meeting-header">
                <div>
                    <p className="eyebrow">Room {room}</p>
                    <h1>{status}</h1>
                    <p className="meeting-debug">ICE: {iceStatus} | candidates {candidateStatus}</p>
                </div>
                <div className={`connection-pill ${mediaConnected ? 'connected' : ''}`}>
                    {connectionLabel}
                </div>
            </header>

            <section className="meeting-grid">
                <article className="video-tile">
                    <video ref={myVideoRef} autoPlay playsInline muted />
                    <div className="tile-label">{name}</div>
                </article>

                {localScreenStream && (
                    <article className="video-tile screen-tile">
                        <video ref={localScreenRef} autoPlay playsInline muted />
                        <div className="tile-label">Your screen</div>
                    </article>
                )}

                {remoteCameraStream ? (
                    <article className="video-tile">
                        <video ref={remoteCameraRef} autoPlay playsInline />
                        <div className="tile-label">Participant</div>
                    </article>
                ) : (
                    <article className="video-tile waiting-tile">
                        <div>
                            <span>Waiting</span>
                            <p>Share this room ID with someone to start the call.</p>
                        </div>
                    </article>
                )}

                {remoteScreenStream && (
                    <article className="video-tile screen-tile">
                        <video ref={remoteScreenRef} autoPlay playsInline />
                        <div className="tile-label">Participant screen</div>
                    </article>
                )}
            </section>

            <footer className="meeting-controls">
                <button className={`round-button ${!isMicOn ? 'off' : ''}`} onClick={toggleMic} type="button" aria-label="Toggle microphone">
                    {isMicOn ? 'Mic' : 'Mute'}
                </button>
                <button className={`round-button ${!isCamOn ? 'off' : ''}`} onClick={toggleCamera} type="button" aria-label="Toggle camera">
                    {isCamOn ? 'Cam' : 'Off'}
                </button>
                <button className={`control-button ${isScreenSharing ? 'active' : ''}`} onClick={handleScreenShare} type="button">
                    {isScreenSharing ? 'Stop presenting' : 'Present'}
                </button>
                <Link className="leave-button" to="/">Leave</Link>
            </footer>
        </main>
    );
}

export default RoomPage;
