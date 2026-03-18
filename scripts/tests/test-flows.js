const http = require('http');

const baseURL = 'http://localhost:3000/api';

async function fetchAPI(path, method, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const options = {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
    };
    const req = http.request(baseURL + path, options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, data }));
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

(async () => {
  console.log("Testing POST /sessoes...");
  // Note: Since we need next-auth, testing via simple HTTP might return 401. 
  // Let's check status first.
  const res = await fetchAPI('/sessoes', 'POST', {
    aluno: 'Teste Aluno',
    orientador: 'Bruno Souza',
    dataHora: '28/02/2026 14:00'
  });
  console.log(res);
})();
