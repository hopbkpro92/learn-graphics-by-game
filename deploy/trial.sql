-- Which Lessons are hard, the hardest first; see docs/trial. Only totals: never add who the Learners are.
SELECT challenge_id AS "Lesson",
       count(*) AS "Bắt đầu",
       count(*) FILTER (WHERE passed = 'own') AS "Tự đạt",
       count(*) FILTER (WHERE passed = 'with_solution') AS "Đạt sau Solution",
       count(*) FILTER (WHERE passed IS NULL) AS "Chưa đạt",
       sum(failed_runs) AS "Run chưa đạt",
       sum(hints_opened) AS "Hint đã mở"
FROM progress
GROUP BY challenge_id
ORDER BY count(*) FILTER (WHERE passed IS NULL) DESC, sum(failed_runs) DESC;
