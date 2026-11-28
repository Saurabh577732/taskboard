const jwt = require("jsonwebtoken");
const User = require("../models/User");

// The "guard": runs before the protected route
const protect = async (req, res, next) => {
  try {
    // 1. Look for the token in the request header
    const authHeader = req.headers.authorization;

    

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Not authorized, no token" });
    }

    // 2. Extract just the token (remove the word "Bearer ")
    const token = authHeader.split(" ")[1];

    // 3. Check the token is real and not expired
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // 4. Find the user the token belongs to (without the password)
    const user = await User.findById(decoded.id).select("-password");

    if (!user) {
      return res.status(401).json({ message: "User no longer exists" });
    }

    // 5. Attach the user to the request so later code can use it
    req.user = user;

    // 6. Let the request continue
    next();
  } catch (error) {
    console.log("Token error:", error.message); // DEBUG LINE (delete later)
    res.status(401).json({ message: "Not authorized, token failed" });
  }
};

module.exports = { protect };