const http = require('http');

const data = JSON.stringify({
    aluno: "ALICE SILVEIRA",
    orientador: "DIEGO MACIEL",
    sessaoN: "04",
    dataHora: "28/02/2026 14:00",
    tipoSessao: "unica",
    linkSala: ""
});

const req = http.request('http://localhost:3000/api/sessoes', {
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
    }
}, (res) => {
    let raw = '';
    res.on('data', chunk => raw += chunk);
    res.on('end', () => {
        console.log("Status:", res.statusCode);
        console.log("Response:", raw);
    });
});
req.write(data);
req.end();
