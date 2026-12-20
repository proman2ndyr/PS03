CREATE TABLE rubrics (
 id INTEGER PRIMARY KEY, round TEXT NOT NULL CHECK(round IN ('Online','Finale')),
 version INTEGER NOT NULL, status TEXT NOT NULL CHECK(status IN ('Draft','Frozen','Retired')),
 effective_at INTEGER, revision INTEGER NOT NULL DEFAULT 1,
 UNIQUE(round,version)
);
CREATE UNIQUE INDEX active_version ON rubrics(round,status) WHERE status!='Retired';
CREATE TABLE criteria (
 id INTEGER PRIMARY KEY, rubric_id INTEGER NOT NULL REFERENCES rubrics(id),
 name TEXT NOT NULL, description TEXT NOT NULL, max_marks REAL NOT NULL CHECK(max_marks>0),
 order_index INTEGER NOT NULL, active INTEGER NOT NULL, UNIQUE(rubric_id,order_index)
);
-- A round can be enabled independently for any current assignment.
CREATE TABLE round_assignments (
 assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
 round TEXT NOT NULL CHECK(round IN ('Online','Finale')), PRIMARY KEY(assignment_id,round)
);
INSERT INTO round_assignments SELECT id,'Online' FROM assignments;
INSERT INTO round_assignments SELECT id,'Finale' FROM assignments;
CREATE TRIGGER include_new_pair AFTER INSERT ON assignments BEGIN
 INSERT INTO round_assignments VALUES(new.id,'Online');
 INSERT INTO round_assignments VALUES(new.id,'Finale');
END;
-- Assignment IDs are AUTOINCREMENT. Retain the original pair after PS 01 removal.
CREATE TABLE evaluations (
 id INTEGER PRIMARY KEY, assignment_id INTEGER NOT NULL, judge_id INTEGER NOT NULL REFERENCES judges(id),
 team_id INTEGER NOT NULL REFERENCES teams(id), round TEXT NOT NULL,
 rubric_id INTEGER NOT NULL REFERENCES rubrics(id),
 status TEXT NOT NULL CHECK(status IN ('Draft','Submitted','Reopened')),
 total_score REAL NOT NULL,max_total REAL NOT NULL,comments TEXT NOT NULL,
 submitted_at INTEGER, updated_at INTEGER NOT NULL, revision INTEGER NOT NULL,
 UNIQUE(assignment_id,round)
);
CREATE TABLE evaluation_marks (
 evaluation_id INTEGER NOT NULL REFERENCES evaluations(id), criterion_id INTEGER NOT NULL REFERENCES criteria(id),
 marks REAL NOT NULL CHECK(marks>=0), PRIMARY KEY(evaluation_id,criterion_id)
);
CREATE TABLE evaluation_audit (
 id INTEGER PRIMARY KEY, evaluation_id INTEGER NOT NULL REFERENCES evaluations(id),
 actor_id TEXT NOT NULL, action TEXT NOT NULL, reason TEXT NOT NULL,
 old_values TEXT,new_values TEXT NOT NULL,created_at INTEGER NOT NULL
);
CREATE INDEX eval_logs ON evaluation_audit(evaluation_id,id);
CREATE TABLE rubric_log(id INTEGER PRIMARY KEY,actor TEXT,action TEXT,details TEXT,at INTEGER);
INSERT INTO rubrics(id,round,version,status,effective_at) VALUES
 (1,'Online',1,'Frozen',unixepoch()*1000),(2,'Finale',1,'Draft',NULL);
INSERT INTO criteria(rubric_id,name,description,max_marks,order_index,active) VALUES
 (1,'Novelty','How clearly does the idea improve on existing solutions?',20,1,1),
 (1,'Technical approach','Do the architecture and methods address the stated problem?',20,2,1),
 (1,'Feasibility','Could the team operate this reliably with its available resources?',20,3,1),
 (1,'Implementation','What works today and how well has the team tested it?',20,4,1),
 (1,'Clarity and Q&A','Can the team explain results and answer questions with evidence?',20,5,1),
 (2,'Working prototype','Can the team demonstrate the complete workflow?',40,1,1),
 (2,'Impact','How well does the solution address the intended users’ needs?',30,2,1),
 (2,'Technical depth','How convincingly does the team defend its choices?',30,3,1);
