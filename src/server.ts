import { app } from './app.js';
import { env } from './config/env.js';

const server = app.listen(env.PORT, () => {
  console.log(`shopfront-api listening on port ${env.PORT} (${env.NODE_ENV})`);
});

function shutdown(signal: string): void {
  //Server-ის სწორად გაჩერება.
  console.log(`Received ${signal}, shutting down.`);
  server.close(() => {
    //აღარ მიიღო ახალი Requests, დაელოდე მიმდინარე Requests-ის დასრულებას და მერე გაითიშე.
    process.exit(0); //დახურე Node.js პროცესი.0 ყველაფერი კარგად დასრულდა.1 შეცდომით დასრულდა.
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM')); //ეს Node.js-ის ჩაშენებული მეთოდია.იგი უსმენს events
//SIGTERM ნიშნავს-ოპერაციულმა სისტემამ ან Docker-მა სთხოვა პროგრამას, რომ გაითიშოს.
process.on('SIGINT', () => shutdown('SIGINT'));
