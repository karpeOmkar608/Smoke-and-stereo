export const csvCell = (value: unknown) =>
  '"' +
  String(value ?? '')
    .replace(/^(?:\s*[=+@-]|[\t\r\n])/, "'$&")
    .replaceAll('"', '""') +
  '"';
