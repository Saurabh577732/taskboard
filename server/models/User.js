const mongoose = require("mongoose");

// A schema describes what a User looks like in the database
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,   // must be provided
      trim: true,       // removes extra spaces
    },
    email: {
      type: String,
      required: true,
      unique: true,     // no two users can share an email
      lowercase: true,  // saves emails in small letters
      trim: true,
    },
    password: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }  // automatically adds createdAt and updatedAt
);

// Turn the schema into a model we can use in code
module.exports = mongoose.model("User", userSchema);