require("dotenv").config();

const http = require("http");
const app = require("./app");
const connectDB = require("./config/db");
const setupSocket = require("./socket");

connectDB();

// Express and Socket.io share the same server
const server = http.createServer(app);
setupSocket(server, app);

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});