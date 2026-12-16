const jwt = require("jsonwebtoken");
const env = require("./environment");

function signToken(payload) {
    const options = {
        expiresIn: env.JWT_EXPIRES_IN,
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE
    };

    return jwt.sign(payload, env.JWT_SECRET, options);
}

function verifyToken(token) {
    const options = {
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE
    };

    return jwt.verify(token, env.JWT_SECRET, options);
}

module.exports = {
    signToken,
    verifyToken
};
