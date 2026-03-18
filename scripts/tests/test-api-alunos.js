const http = require('http');

const data = JSON.stringify({
    nome: "TESTE ALUNO 2",
    email: "teste@teste.com",
    telefone: "1199999999",
    cpf: "11111111111",
    etapa: "2",
    servico: "BS FLOW"
});

const req = http.request('http://localhost:3000/api/matriculas', {
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
    }
}, (res) => {
    let raw = '';
    res.on('data', chunk => raw += chunk);
    res.on('end', () => {
        console.log("ALUNOS Status:", res.statusCode);
        console.log("ALUNOS Response:", raw);
    });
});
req.write(data);
req.end();
