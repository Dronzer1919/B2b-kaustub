export const ok = (body, status = 200) => ({ status, body });

export const error = (status, code, message, fields) => ({
  status,
  body: fields ? { code, message, fields } : { code, message },
});
