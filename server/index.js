const {Server} = require("socket.io");

const http = require('http');

const server = http.createServer();
const io = new Server(server,{
    cors:{
        origin:"*",
        methods:['GET','POST']
    }
});


io.on('connection',(socket)=>{
    console.log(`socket connected`,socket.id);
    socket.on('room-join',async data => {
        const {name,room} = data;
        const existingUsers = await io.in(room).fetchSockets();

        socket.data.name = name;
        socket.data.room = room;

        socket.join(room);

        socket.to(room).emit('user-joined',{
            userName:name,
            id:socket.id
        });

        io.to(socket.id).emit('room-joined',{
            ...data,
            users: existingUsers.map((userSocket) => ({
                id:userSocket.id,
                userName:userSocket.data.name
            }))
        });
    });

    socket.on('user-call',({to,offer})=>{
        io.to(to).emit('incoming-call',{
            from:socket.id,
            name:socket.data.name,
            offer
        });
    });

    socket.on('ready-to-call',({to})=>{
        io.to(to).emit('user-ready',{
            from:socket.id,
            name:socket.data.name
        });
    });

    socket.on('call-accepted',({to,ans})=>{
        io.to(to).emit('call-accepted',{
            from:socket.id,
            ans
        })
    });

    socket.on('ice-candidate',({to,candidate})=>{
        io.to(to).emit('ice-candidate',{
            from:socket.id,
            candidate
        });
    });

    socket.on('screen-share-started',({to,streamId})=>{
        io.to(to).emit('screen-share-started',{
            from:socket.id,
            streamId
        });
    });

    socket.on('screen-share-stopped',({to})=>{
        io.to(to).emit('screen-share-stopped',{
            from:socket.id
        });
    });

    socket.on("disconnect",()=>{
        if(socket.data.room){
            socket.to(socket.data.room).emit('user-left',{
                id:socket.id,
                name:socket.data.name
            });
        }

        console.log("User disconnected : ",socket.data.name || socket.id);
    })
});


server.listen(8000,()=>{
    console.log("signaling server running on port 8000");
});
