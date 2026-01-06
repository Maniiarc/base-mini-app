const https = require('https');

// URL to check
const url = 'https://base-survivor-miniapp.vercel.app/.well-known/farcaster.json';

https.get(url, (res) => {
  console.log('Status Code:', res.statusCode);
  console.log('Headers:', res.headers);
  
  let data = '';
  
  res.on('data', (chunk) => {
    data += chunk;
  });
  
  res.on('end', () => {
    console.log('Response Body:');
    console.log(data);
  });
}).on('error', (err) => {
  console.log('Error:', err.message);
});
