// Bring in mongoose, the tool that talks to MongoDB
const mongoose = require("mongoose");

// A function that connects to the database
const connectDB = async () => {
  try {
    // Use the address stored in the .env file
    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB connected");
  } catch (error) {
    // If something goes wrong, show the reason and stop the server
    console.error("MongoDB connection failed:", error.message);
    process.exit(1);
  }
};

// Share this function so other files can use it
module.exports = connectDB;