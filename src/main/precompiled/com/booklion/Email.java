package com.booklion;

import org.apache.logging.log4j.Level;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;
import org.apache.logging.log4j.core.config.Configurator;
import org.kissweb.RestClient;
import org.kissweb.json.JSONObject;
import org.kissweb.restServer.MainServlet;

/**
 * Send an HTML email through Postmark.  Settings come from <code>application.ini</code>:
 * <code>EmailEnabled</code>, <code>PostmarkUrl</code>, <code>PostmarkToken</code>,
 * <code>EmailFromName</code> and <code>EmailFromAddress</code>.
 * <br><br>
 * When <code>EmailEnabled</code> is not <code>true</code>, the email is written to the server
 * log instead of being sent.
 */
public final class Email {

    private static final Logger logger = LogManager.getLogger(Email.class);

    static {
        //  The root logger is at "error"; the disabled-email messages are logged at info.
        Configurator.setLevel(logger, Level.INFO);
    }

    private Email() {
    }

    /**
     * Send an HTML email from the configured BookLion address.
     *
     * @param toName    the recipient's name (may be null)
     * @param toAddress the recipient's email address
     * @param subject   the subject line
     * @param html      the HTML body
     */
    public static void send(String toName, String toAddress, String subject, String html) {
        send(env("EmailFromName"), env("EmailFromAddress"), toName, toAddress, subject, html);
    }

    /**
     * Send an HTML email.
     *
     * @param fromName    the sender's name (may be null)
     * @param fromAddress the sender's email address
     * @param toName      the recipient's name (may be null)
     * @param toAddress   the recipient's email address
     * @param subject     the subject line
     * @param html        the HTML body
     */
    public static void send(String fromName, String fromAddress, String toName, String toAddress, String subject, String html) {
        send(fromName, fromAddress, toName, toAddress, null, subject, html);
    }

    /**
     * Send an HTML email with a Reply-To address.
     *
     * @param fromName    the sender's name (may be null)
     * @param fromAddress the sender's email address
     * @param toName      the recipient's name (may be null)
     * @param toAddress   the recipient's email address
     * @param replyTo     where replies go (null for the sender)
     * @param subject     the subject line
     * @param html        the HTML body
     */
    public static void send(String fromName, String fromAddress, String toName, String toAddress, String replyTo, String subject, String html) {
        String from = address(fromName, fromAddress);
        String to = address(toName, toAddress);
        if (!"true".equalsIgnoreCase(env("EmailEnabled"))) {
            logger.info("EmailEnabled is off; not sending.  From: " + from + "  To: " + to + (replyTo == null ? "" : "  Reply-To: " + replyTo) + "  Subject: " + subject + "\n" + html);
            return;
        }
        JSONObject headers = new JSONObject();
        headers.put("Accept", "application/json");
        headers.put("Content-Type", "application/json");
        headers.put("X-Postmark-Server-Token", env("PostmarkToken"));
        JSONObject data = new JSONObject();
        data.put("MessageStream", "outbound");
        data.put("From", from);
        data.put("To", to);
        if (replyTo != null && !replyTo.isEmpty())
            data.put("ReplyTo", replyTo);
        data.put("Subject", subject);
        data.put("HtmlBody", html == null || html.isEmpty() ? "Blank message" : html);
        try {
            RestClient rc = new RestClient();
            rc.jsonCall("POST", env("PostmarkUrl"), data, headers);
            int code = rc.getResponseCode();
            if (code < 200 || code > 299)
                logger.error("Postmark error " + code + " sending to " + to + ": " + rc.getResponseString());
        } catch (Exception e) {
            logger.error("Error sending email to " + to, e);
            throw new RuntimeException("The email could not be sent.", e);
        }
    }

    private static String address(String name, String addr) {
        if (name == null || name.isEmpty())
            return addr;
        if (name.contains(",") || name.contains("\""))
            return "\"" + name.replace("\"", "") + "\" <" + addr + ">";
        return name + " <" + addr + ">";
    }

    private static String env(String key) {
        Object v = MainServlet.getEnvironment(key);
        return v == null ? null : v.toString();
    }
}
