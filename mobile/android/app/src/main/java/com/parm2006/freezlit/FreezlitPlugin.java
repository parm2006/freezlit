package com.parm2006.freezlit;

import android.app.Activity;
import android.content.Intent;
import android.speech.tts.TextToSpeech;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.*;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.OutputStream;
import java.util.Locale;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;

@CapacitorPlugin(name = "Freezlit")
public class FreezlitPlugin extends Plugin {
    private final ExecutorService storage = Executors.newSingleThreadExecutor();
    private TextToSpeech speech;
    private volatile boolean speechReady;
    private volatile boolean exporting;

    @Override public void load() {
        speech = new TextToSpeech(getContext(), status -> speechReady = status == TextToSpeech.SUCCESS);
    }

    private void trusted(PluginCall call, Runnable operation) {
        getActivity().runOnUiThread(() -> {
            String url = getBridge().getWebView().getUrl();
            if (url != null && (url.equals("https://localhost") || url.startsWith("https://localhost/"))) operation.run();
            else call.reject("Only the bundled app can use its local files.");
        });
    }

    private LibraryStore store() throws Exception { return new LibraryStore(new File(getContext().getFilesDir(), "Freezlit")); }

    @PluginMethod public void loadLibrary(PluginCall call) {
        trusted(call, () -> storage.execute(() -> { try { call.resolve(new JSObject(store().load().toString())); } catch (Exception error) { call.reject(error.getMessage(), error); } }));
    }

    @PluginMethod public void saveLibrary(PluginCall call) {
        trusted(call, () -> storage.execute(() -> {
            try { String revision = store().save(call.getObject("library"), call.getString("expectedRevision")); call.resolve(new JSObject().put("ok", true).put("revision", revision)); }
            catch (LibraryStore.Conflict error) { call.resolve(new JSObject().put("ok", false).put("code", "conflict")); }
            catch (Exception error) { call.reject(error.getMessage(), error); }
        }));
    }

    @PluginMethod public void exportLibrary(PluginCall call) {
        trusted(call, () -> {
        if (exporting) { call.reject("Finish the current export first."); return; }
        exporting = true;
        String name = new File(call.getString("name", "freezlit-library.json")).getName();
        if (!name.endsWith(".json")) name += ".json";
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE, name);
        try { startActivityForResult(call, intent, "exported"); }
        catch (Exception error) { exporting = false; call.reject("No file picker is available.", error); }
        });
    }

    @ActivityCallback private void exported(PluginCall call, ActivityResult result) {
        if (call == null) { exporting = false; return; }
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            exporting = false; call.resolve(new JSObject().put("cancelled", true)); return;
        }
        storage.execute(() -> {
            try {
                byte[] data = LibraryStore.encode(call.getObject("library"), false);
                try (OutputStream output = getContext().getContentResolver().openOutputStream(result.getData().getData(), "wt")) {
                    if (output == null) throw new java.io.IOException("Could not open the selected file.");
                    output.write(data); output.flush();
                }
                call.resolve(new JSObject().put("ok", true));
            } catch (Exception error) { call.reject("Backup export failed. Your app library is unchanged.", error); }
            finally { exporting = false; }
        });
    }

    @PluginMethod public void speak(PluginCall call) {
        trusted(call, () -> {
        String text = call.getString("text");
        if (text == null || text.length() > 50000) { call.reject("Speech needs text shorter than 50,000 characters."); return; }
        if (!speechReady) { call.reject("Speech is not ready. Check that a system speech voice is installed."); return; }
        int language = speech.setLanguage(Locale.forLanguageTag(call.getString("language", "en-US")));
        if (language < 0) { call.reject("Install a system voice for this language in Android settings."); return; }
        speech.setSpeechRate(.9f);
        if (speech.speak(text, TextToSpeech.QUEUE_FLUSH, null, "freezlit") == TextToSpeech.ERROR) call.reject("Speech could not start.");
        else call.resolve();
        });
    }

    @PluginMethod public void cancelSpeech(PluginCall call) {
        trusted(call, () -> { if (speech != null) speech.stop(); call.resolve(); });
    }

    @Override protected void handleOnDestroy() {
        if (speech != null) speech.shutdown();
        storage.shutdown();
    }
}
