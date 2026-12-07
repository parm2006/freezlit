package com.parm2006.freezlit;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        registerPlugin(FreezlitPlugin.class);
        super.onCreate(state);
    }

    @Override public void onPause() {
        if (bridge != null) bridge.getWebView().evaluateJavascript("window.freezlitFlushPendingWork?.()", null);
        super.onPause();
    }
}
