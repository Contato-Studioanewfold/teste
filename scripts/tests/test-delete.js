const http = require("http");

const data = JSON.stringify({ id: "invalid-id", deleteScope: "this" });

const options = {
    hostname: "localhost",
    port: 3000,
    path: "/api/sessoes",
    method: "DELETE",
    headers: {
        "Content-Type": "application/json",
        "Content-Length": data.length,
    },
};

const req = http.request(options, (res) => {
    let responseBody = "";
    res.on("data", (chunk) => {
        responseBody += chunk;
    });
    res.on("end", () => {
        console.log(`Status: ${res.statusCode}`);
        console.log(`Body: ${responseBody}`);
    });
});

req.on("error", (error) => {
    console.error(`Request error: ${error.message}`);
});

req.write(data);
req.end();
