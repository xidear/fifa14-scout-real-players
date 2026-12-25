package com.zcode.jersey;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.TextView;

/**
 * Adds the jersey editor entry as a child view of Fifa14Activity's own window.
 * This is not an overlay window: it lives inside the game Activity, uses no
 * SYSTEM_ALERT_WINDOW permission and has no launcher icon of its own.
 */
public final class GameEntry {
    private static final String TAG = "zcode_jersey_entry";

    private GameEntry() {}

    public static void install(Activity activity) {
        try {
            View old = activity.getWindow().getDecorView().findViewWithTag(TAG);
            if (old != null) {
                old.bringToFront();
                return;
            }
            final TextView button = new TextView(activity);
            button.setTag(TAG);
            button.setText("改号");
            button.setTextColor(Color.WHITE);
            button.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
            button.setGravity(Gravity.CENTER);
            button.setClickable(true);
            button.setFocusable(true);
            button.setContentDescription("打开 FIFA14 改号");
            button.setPadding(dp(activity, 12), dp(activity, 7), dp(activity, 12), dp(activity, 7));
            GradientDrawable bg = new GradientDrawable();
            bg.setColor(0xDD14532D);
            bg.setCornerRadius(dp(activity, 18));
            bg.setStroke(dp(activity, 1), 0xCC86EFAC);
            button.setBackground(bg);
            button.setElevation(dp(activity, 6));
            button.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    activity.startActivity(new Intent(activity, JerseyActivity.class));
                }
            });
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.WRAP_CONTENT,
                    FrameLayout.LayoutParams.WRAP_CONTENT,
                    Gravity.END | Gravity.CENTER_VERTICAL);
            lp.rightMargin = dp(activity, 4);
            activity.addContentView(button, lp);
        } catch (Throwable ignored) {
            // Never let the optional entry button stop the actual game from starting.
        }
    }

    private static int dp(Activity activity, int value) {
        return (int) (value * activity.getResources().getDisplayMetrics().density + 0.5f);
    }
}
