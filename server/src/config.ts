export const PORT = Number(process.env.PORT || 5198);
export const DB_URL =
  process.env.FORMKIT_DB_URL ||
  "postgres://postgres:clawhunt123@127.0.0.1:5433/formkit";
