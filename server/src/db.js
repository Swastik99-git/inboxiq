import mongoose from "mongoose";

export async function connectDB(uri) {
  await mongoose.connect(uri);
  // Log the host/db only, never the full URI: Atlas URIs contain a password.
  const { host, name } = mongoose.connection;
  console.log(`✅ MongoDB connected: ${host}/${name}`);
}

export async function disconnectDB() {
  await mongoose.disconnect();
}
