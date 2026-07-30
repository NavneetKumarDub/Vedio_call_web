import React, { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";


const LobbyScreen = () => {
    const [name,setName] = useState('');
    const [room,setRoom] = useState('');

    const navigate = useNavigate();

    const handleSubmitForm = useCallback((e)=>{
        e.preventDefault();
        const trimmedName = name.trim();
        const trimmedRoom = room.trim();

        if(!trimmedName || !trimmedRoom) return;

        navigate(`/room/${trimmedRoom}`, {
            state: {
                name: trimmedName,
                room: trimmedRoom
            }
        });
    },[name,room,navigate]);

    return (
        <main className="lobby-page">
            <section className="lobby-panel">
                <div>
                    <p className="eyebrow">Video meeting</p>
                    <h1>Start or join a room</h1>
                    <p className="lobby-copy">
                        Enter your name and a room ID. You will check your camera before joining.
                    </p>
                </div>

                <form className="join-form" onSubmit={handleSubmitForm}>
                    <label htmlFor="name">Your name</label>
                    <input
                        type="text"
                        id="name"
                        value={name}
                        placeholder="Navneet"
                        onChange={(e) => setName(e.target.value)}
                    />

                    <label htmlFor="room">Room ID</label>
                    <input
                        type="text"
                        id="room"
                        value={room}
                        placeholder="team-sync"
                        onChange={(e) => setRoom(e.target.value)}
                    />

                    <button className="primary-button" type="submit">
                        Continue
                    </button>
                </form>
            </section>

            <section className="lobby-preview-card">
                <div className="preview-dots">
                    <span></span>
                    <span></span>
                    <span></span>
                </div>
                <div className="mock-video-grid">
                    <div className="mock-video-tile large-tile">
                        <span>N</span>
                    </div>
                    <div className="mock-side-stack">
                        <div className="mock-video-tile"></div>
                        <div className="mock-video-tile accent"></div>
                    </div>
                </div>
            </section>
        </main>
    )
}

export default LobbyScreen;
