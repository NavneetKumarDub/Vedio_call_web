import React,{createContext,useMemo,useContext} from 'react';
import {io} from 'socket.io-client'


const SocketContext = createContext(null);
export const useSocket = () => {
    const socket = useContext(SocketContext);
    return socket;
}
export const SocketProvider = (props) => {
    const socket = useMemo(() => {
        const serverUrl = process.env.REACT_APP_SOCKET_URL ||
            "https://gfnfmq1w-8000.inc1.devtunnels.ms";

        return io(serverUrl, {
            transports: ["websocket", "polling"],
            reconnection: true,
            reconnectionAttempts: 10,
            reconnectionDelay: 1000,
        });
    },[]);

    return(
        <SocketContext.Provider value = {socket}>
            {props.children}
        </SocketContext.Provider>
    )
}
