import morgan, { type StreamOptions } from 'morgan';

const stream: StreamOptions = {
  write(message) {
    process.stdout.write(message);
  },
};

export const requestLogger = morgan(
  ':method :url :status :res[content-length] - :response-time ms',
  { stream },
);
