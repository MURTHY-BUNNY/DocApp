export default class HttpError extends Error {
  constructor(status, message, field, code) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.field = field;
    this.code = code;
    this.isOperational = true;
  }
}
