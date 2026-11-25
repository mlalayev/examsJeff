CREATE TABLE student_directory_history (
 id BIGSERIAL PRIMARY KEY, student_id TEXT NOT NULL, recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), data JSONB
);
CREATE INDEX ON student_directory_history(student_id, recorded_at DESC, id DESC);
CREATE TABLE student_directory_history_start (started_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp());
INSERT INTO student_directory_history_start DEFAULT VALUES;
CREATE FUNCTION capture_student_directory(student_key TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO student_directory_history(student_id,data)
 SELECT student_key, (SELECT jsonb_build_object('id',u.id,'firstName',u."firstName",'lastName',u."lastName",'email',u.email,'approved',u.approved,'branchId',u."branchId",'createdAt',u."createdAt",'branch',(SELECT jsonb_build_object('id',b.id,'name',b.name) FROM branches b WHERE b.id=u."branchId"),'studentProfile',(SELECT to_jsonb(p) FROM student_profiles p WHERE p."studentId"=u.id)) FROM users u WHERE u.id=student_key AND u.role='STUDENT');
END $$;
CREATE FUNCTION track_student_directory() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='users' THEN
  PERFORM capture_student_directory(CASE WHEN TG_OP='DELETE' THEN OLD.id ELSE NEW.id END);
 ELSE
  PERFORM capture_student_directory(CASE WHEN TG_OP='DELETE' THEN OLD."studentId" ELSE NEW."studentId" END);
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER student_directory_user AFTER INSERT OR UPDATE OR DELETE ON users FOR EACH ROW EXECUTE FUNCTION track_student_directory();
CREATE TRIGGER student_directory_profile AFTER INSERT OR UPDATE OR DELETE ON student_profiles FOR EACH ROW EXECUTE FUNCTION track_student_directory();
SELECT capture_student_directory(id) FROM users WHERE role='STUDENT';
