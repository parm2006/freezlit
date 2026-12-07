package com.parm2006.freezlit;

import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.json.JSONObject;
import org.json.JSONTokener;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class NativeAppTest {
    private ActivityScenario<MainActivity> scenario;

    private String js(String script) throws Exception {
        CountDownLatch done = new CountDownLatch(1); AtomicReference<String> result = new AtomicReference<>();
        scenario.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(script, value -> { result.set(value); done.countDown(); }));
        assertTrue("Native JavaScript callback timed out", done.await(10, TimeUnit.SECONDS));
        return result.get();
    }

    private void waitFor(String condition) throws Exception {
        long deadline = System.currentTimeMillis() + 30000;
        while (System.currentTimeMillis() < deadline) { if ("true".equals(js("Boolean(" + condition + ")"))) return; Thread.sleep(100); }
        fail("Native app condition timed out: " + condition);
    }

    @Test public void bundledAppUsesNativeFilesAndSurvivesRecreation() throws Exception {
        scenario = ActivityScenario.launch(MainActivity.class);
        try {
            waitFor("document.querySelector('.study-card')");
            String script;
            try (InputStream input = InstrumentationRegistry.getInstrumentation().getContext().getAssets().open("native-mobile-smoke.js")) {
                ByteArrayOutputStream output = new ByteArrayOutputStream(); byte[] buffer = new byte[8192]; int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                script = output.toString("UTF-8");
            }
            js("window.__nativeProof=null;(async()=>{" + script + "})().then(value=>window.__nativeProof=value).catch(error=>window.__nativeProof={passed:false,error:String(error)});true");
            waitFor("window.__nativeProof!==null");
            String json = (String)new JSONTokener(js("JSON.stringify(window.__nativeProof)")).nextValue();
            JSONObject report = new JSONObject(json);
            assertTrue(report.toString(), report.getBoolean("passed"));
            File directory = InstrumentationRegistry.getInstrumentation().getTargetContext().getFilesDir();
            try (FileOutputStream output = new FileOutputStream(new File(directory,"native-proof.json"))) { output.write(json.getBytes(StandardCharsets.UTF_8)); }
            scenario.recreate();
            waitFor("document.querySelector('h1')?.textContent==='Native phone proof'");
            assertEquals("true",js("Boolean(document.querySelector('.study-card'))"));
        } finally { scenario.close(); }
    }

    @Test public void atomicStoreRetainsPreviousAndRejectsStaleWriters() throws Exception {
        File folder = new File(InstrumentationRegistry.getInstrumentation().getTargetContext().getCacheDir(),"store-test-"+System.nanoTime());
        LibraryStore store = new LibraryStore(folder);
        JSONObject first = new JSONObject("{\"version\":1,\"decks\":[{\"title\":\"First\",\"cards\":[]}]}");
        assertTrue(store.load().isNull("library"));
        String revision = store.save(first,"empty");
        try { store.save(first,"empty"); fail("Stale save accepted"); } catch (LibraryStore.Conflict expected) {}
        JSONObject second = new JSONObject(first.toString());second.getJSONArray("decks").getJSONObject(0).put("title","Second");
        store.save(second,revision);
        assertEquals("Second",new LibraryStore(folder).load().getJSONObject("library").getJSONArray("decks").getJSONObject(0).getString("title"));
        try (FileInputStream input = new FileInputStream(new File(folder,"library.previous.json"))) {
            byte[] bytes = new byte[(int)input.getChannel().size()];int count=input.read(bytes);
            assertEquals(bytes.length,count);assertEquals(first.toString(),new String(bytes,StandardCharsets.UTF_8));
        }
    }
}
