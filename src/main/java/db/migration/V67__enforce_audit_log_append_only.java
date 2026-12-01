package db.migration;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

import java.sql.ResultSet;
import java.sql.Statement;

public class V67__enforce_audit_log_append_only extends BaseJavaMigration {
    @Override
    public void migrate(Context context) throws Exception {
        String versionComment;
        try (Statement statement = context.getConnection().createStatement();
             ResultSet result = statement.executeQuery(
                     "SELECT @@version_comment")) {
            result.next();
            versionComment = result.getString(1);
        }

        if (versionComment != null
                && versionComment.toLowerCase().contains("tidb")) {
            return;
        }

        try (Statement statement = context.getConnection().createStatement()) {
            try (ResultSet updateTrigger = statement.executeQuery("""
                    SELECT COUNT(*) FROM INFORMATION_SCHEMA.TRIGGERS
                    WHERE TRIGGER_SCHEMA = DATABASE()
                      AND TRIGGER_NAME = 'trg_audit_logs_block_update'
                    """)) {
                updateTrigger.next();
                if (updateTrigger.getInt(1) == 0) {
                    statement.executeUpdate("""
                            CREATE TRIGGER trg_audit_logs_block_update
                            BEFORE UPDATE ON audit_logs
                            FOR EACH ROW
                            SIGNAL SQLSTATE '45000'
                                SET MESSAGE_TEXT = 'audit_logs is append-only'
                            """);
                }
            }
            try (ResultSet deleteTrigger = statement.executeQuery("""
                    SELECT COUNT(*) FROM INFORMATION_SCHEMA.TRIGGERS
                    WHERE TRIGGER_SCHEMA = DATABASE()
                      AND TRIGGER_NAME = 'trg_audit_logs_block_delete'
                    """)) {
                deleteTrigger.next();
                if (deleteTrigger.getInt(1) == 0) {
                    statement.executeUpdate("""
                            CREATE TRIGGER trg_audit_logs_block_delete
                            BEFORE DELETE ON audit_logs
                            FOR EACH ROW
                            SIGNAL SQLSTATE '45000'
                                SET MESSAGE_TEXT = 'audit_logs is append-only'
                            """);
                }
            }
        }
    }
}
