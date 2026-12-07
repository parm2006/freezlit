package com.parm2006.freezlit;

import android.util.AtomicFile;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

final class LibraryStore {
    static final int MAX_BYTES = 100 * 1024 * 1024;
    private static final Object LOCK = new Object();
    private final AtomicFile current, previous;

    static final class Conflict extends Exception {}

    LibraryStore(File directory) throws IOException {
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("Cannot open app storage.");
        current = new AtomicFile(new File(directory, "library.json"));
        previous = new AtomicFile(new File(directory, "library.previous.json"));
    }

    static byte[] encode(JSONObject library, boolean enforceLimit) throws Exception {
        if (library == null) throw new IOException("A library is required.");
        JSONArray decks = library.optJSONArray("decks");
        if (decks == null || decks.length() > 10000) throw new IOException("Invalid library. Existing data is preserved.");
        for (int i = 0; i < decks.length(); i++) {
            if (decks.getJSONObject(i).optJSONArray("cards") == null) throw new IOException("Invalid deck.");
        }
        byte[] data = library.toString().getBytes(StandardCharsets.UTF_8);
        if (enforceLimit && data.length > MAX_BYTES) throw new IOException("The library exceeds 100 MB. Export a backup and reduce large images.");
        return data;
    }

    private static byte[] read(AtomicFile file) throws IOException {
        try (FileInputStream input = file.openRead(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            if (input.getChannel().size() > MAX_BYTES) throw new IOException("The library exceeds 100 MB.");
            byte[] buffer = new byte[8192]; int count;
            while ((count = input.read(buffer)) != -1) {
                if (output.size() + count > MAX_BYTES) throw new IOException("The library exceeds 100 MB.");
                output.write(buffer, 0, count);
            }
            return output.toByteArray();
        } catch (FileNotFoundException error) {
            if (file.getBaseFile().exists() || new File(file.getBaseFile() + ".bak").exists()) throw error;
            return null;
        }
    }

    private static String revision(byte[] data) throws Exception {
        if (data == null) return "empty";
        StringBuilder result = new StringBuilder();
        for (byte value : MessageDigest.getInstance("SHA-256").digest(data)) result.append(String.format("%02x", value & 255));
        return result.toString();
    }

    private static void write(AtomicFile file, byte[] data) throws IOException {
        FileOutputStream output = null;
        try { output = file.startWrite(); output.write(data); file.finishWrite(output); }
        catch (IOException error) { file.failWrite(output); throw error; }
    }

    JSONObject load() throws Exception {
        synchronized (LOCK) {
            byte[] data = read(current);
            JSONObject library = data == null ? null : new JSONObject(new String(data, StandardCharsets.UTF_8));
            if (library != null) encode(library, true);
            return new JSONObject().put("library", library == null ? JSONObject.NULL : library).put("revision", revision(data));
        }
    }

    String save(JSONObject library, String expectedRevision) throws Exception {
        byte[] data = encode(library, true);
        synchronized (LOCK) {
            byte[] old = read(current);
            if (expectedRevision == null || !expectedRevision.equals(revision(old))) throw new Conflict();
            if (old != null) write(previous, old);
            write(current, data);
            String revision = revision(data);
            if (!revision.equals(revision(read(current)))) throw new IOException("The save could not be confirmed. Export a backup before reopening.");
            return revision;
        }
    }
}
