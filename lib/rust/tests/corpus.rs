//! The shared Lojban corpus (tests/README.md, "Corpus cases"): the core
//! sample of `tests/core.txt` by default, or the cases that `GENCMU_CORPUS`
//! selects. Cases run on a pool of threads sharing one loaded pipeline each;
//! `GENCMU_CORPUS_WORKERS` sets how many threads. With one worker,
//! `GENCMU_CORE_DUMP` writes the core results in ID order to a new JSONL file.

mod common;

use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs::{self, File, OpenOptions};
use std::io::{self, BufWriter, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

use common::{feature_names, parse_json, repository, Value};

#[derive(Clone, Copy)]
enum Driver {
    V49,
}

fn select(version: i64) -> Result<Driver, gencmu::ErrorKind> {
    match version {
        49 => {
            assert_eq!(gencmu::tools::DOM_FORMAT, 49);
            Ok(Driver::V49)
        }
        _ => Err(gencmu::ErrorKind::Usage),
    }
}

impl Driver {
    fn load_bundled(self, name: &str) -> Result<gencmu::Pipeline, gencmu::Error> {
        match self {
            Self::V49 => gencmu::load_pipeline(name),
        }
    }

    fn load_sources<'a>(
        self,
        sources: impl IntoIterator<Item = (&'a str, &'a str)>,
        path: &str,
    ) -> Result<gencmu::Pipeline, gencmu::Error> {
        match self {
            Self::V49 => gencmu::load_pipeline_sources(sources, path),
        }
    }
}

struct CoreDump {
    destination: PathBuf,
    temporary: Option<PathBuf>,
    writer: Arc<Mutex<BufWriter<File>>>,
}

impl CoreDump {
    fn new(destination: PathBuf) -> io::Result<Self> {
        Self::require_fresh(&destination)?;
        let mut name = destination.as_os_str().to_os_string();
        name.push(".tmp");
        let temporary = PathBuf::from(name);
        let writer = BufWriter::new(OpenOptions::new().write(true).create_new(true).open(&temporary)?);
        Ok(Self { destination, temporary: Some(temporary), writer: Arc::new(Mutex::new(writer)) })
    }

    fn require_fresh(path: &Path) -> io::Result<()> {
        match fs::symlink_metadata(path) {
            Ok(_) => Err(io::Error::new(io::ErrorKind::AlreadyExists, format!("{} already exists", path.display()))),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
            Err(error) => Err(error),
        }
    }

    fn finish(mut self) -> io::Result<()> {
        self.writer.lock().unwrap().flush()?;
        Self::require_fresh(&self.destination)?;
        fs::rename(self.temporary.as_ref().unwrap(), &self.destination)?;
        self.temporary = None;
        Ok(())
    }
}

impl Drop for CoreDump {
    fn drop(&mut self) {
        if let Some(path) = &self.temporary {
            let _ = fs::remove_file(path);
        }
    }
}

fn read_cases(text: &str) -> Result<Vec<Value>, String> {
    text.lines().filter(|line| !line.bytes().all(|byte| matches!(byte, b' ' | b'\t' | b'\r'))).map(parse_json).collect()
}

/// The folders of `tests/` that a value of `GENCMU_CORPUS` reads.
fn corpus_folders(value: &str) -> Result<&'static [&'static str], String> {
    match value {
        "core" | "main" => Ok(&["corpus"]),
        "extra" => Ok(&["corpus-extra"]),
        "full" => Ok(&["corpus", "corpus-extra"]),
        _ => Err(format!("GENCMU_CORPUS is {value:?}, not core, main, extra or full")),
    }
}

/// Every case of a corpus folder of `tests/`, in file order.
fn folder_cases(folder: &str) -> Vec<Value> {
    let mut files: Vec<_> = std::fs::read_dir(repository().join("tests").join(folder))
        .into_iter()
        .flatten()
        .map(|entry| entry.expect("an entry").path())
        .filter(|path| path.extension().is_some_and(|extension| extension == "jsonl"))
        .collect();
    files.sort();
    let mut cases = Vec::new();
    for file in files {
        let text = std::fs::read_to_string(&file).expect("a corpus file");
        cases.extend(read_cases(&text).unwrap_or_else(|error| panic!("{}: {error}", file.display())));
    }
    assert!(!cases.is_empty(), "tests/{folder}/ is missing or holds no case");
    cases
}

#[test]
fn an_unknown_corpus_selection_is_refused() {
    for value in ["all", "Full", ""] {
        assert_eq!(corpus_folders(value), Err(format!("GENCMU_CORPUS is \"{value}\", not core, main, extra or full")));
    }
}

#[test]
#[should_panic(expected = "tests/no-corpus/ is missing or holds no case")]
fn a_corpus_folder_with_no_case_is_refused() {
    folder_cases("no-corpus");
}

#[test]
fn jsonl_reader_refuses_non_json_whitespace() {
    let record = r#"{"id":"whitespace","pipeline":"lojban/cll","text":"","expect":"accept"}"#;
    let mut accepted = Vec::new();
    for whitespace in [
        '\u{b}', '\u{c}', '\u{85}', '\u{a0}', '\u{1680}', '\u{2007}', '\u{2028}', '\u{2029}', '\u{202f}', '\u{3000}',
        '\u{feff}',
    ] {
        for text in [
            format!("{whitespace}\n{record}\n"),
            format!("{record}\n{whitespace}\n"),
            format!(" \t{whitespace}\r\n{record}\n"),
            format!("{record}\n \t{whitespace}\r\n"),
            format!("{whitespace}{record}\n"),
            format!("{record}{whitespace}\n"),
        ] {
            if read_cases(&text).is_ok() {
                accepted.push(text);
            }
        }
    }
    assert!(accepted.is_empty(), "accepted invalid JSONL whitespace: {accepted:?}");
}

#[test]
fn jsonl_reader_keeps_records_and_json_whitespace() {
    for text in ["", "\n", " \t\r\n\t \n\r"] {
        assert!(read_cases(text).unwrap().is_empty(), "{text:?}");
    }
    let record = r#"{"id":"whitespace","pipeline":"lojban/cll","text":"","expect":"accept"}"#;
    for text in [record.to_string(), format!(" \t\r\n \t{record}\t\r\n\r\n")] {
        assert_eq!(read_cases(&text).unwrap(), vec![parse_json(record).unwrap()]);
    }
    let string_record = r#"{"text":" \u000b\u000c\u2028\ufeff"}"#;
    assert_eq!(
        read_cases(&format!("\n{record}\r\n{string_record}\n\t\n")).unwrap(),
        vec![parse_json(record).unwrap(), parse_json(string_record).unwrap()]
    );
}

fn string(value: &str) -> Value {
    Value::String(value.to_string())
}

/// Holds the canonical result of a case to the invariants of a tie, as the
/// engine-case runner does (tests/README.md).
fn invariants(json: &Value) -> Result<(), String> {
    let problems = common::result_problems(json);
    if problems.is_empty() {
        Ok(())
    } else {
        Err(format!("the result breaks an invariant: {}", problems.join("; ")))
    }
}

/// What gencmu makes of a case, in the case's own terms, or how its result
/// breaks an invariant.
fn outcome(
    pipeline: &gencmu::Pipeline,
    case: &Value,
    dump: Option<&Mutex<BufWriter<File>>>,
) -> Result<BTreeMap<&'static str, Value>, String> {
    let text = case.get("text").and_then(Value::str).expect("a text");
    let options = gencmu::ParseOptions {
        features: feature_names(case.get("features")),
        without_features: feature_names(case.get("withoutFeatures")),
        ..gencmu::ParseOptions::default()
    };
    let run = || gencmu::tools::with_elision_checks(|| pipeline.parse(text, &options).expect("a parse"));
    let (result, checks) = if let Some(path) = std::env::var_os("GENCMU_BOUNDARY_SPLITS") {
        static LOG: std::sync::OnceLock<Mutex<std::fs::File>> = std::sync::OnceLock::new();
        let log = LOG.get_or_init(|| Mutex::new(std::fs::File::create(path).expect("the boundary split log")));
        let (result, statistics) = gencmu::tools::with_slot_statistics(run);
        let id = case.get("id").and_then(Value::str).unwrap_or("?");
        for (recognition, stats) in statistics.iter().enumerate() {
            for split in &stats.boundary_splits {
                writeln!(log.lock().unwrap(), "{id}\t{recognition}\t{split:?}").expect("write a boundary split");
            }
        }
        result
    } else {
        run()
    };
    // No corpus case gives elision-witness-lost, and every check of
    // elision-only that ran keeps its witness, whatever the case expects
    // (tests/README.md).
    if let Some(problem) = common::witness_problem(&result, &checks) {
        return Err(problem);
    }
    let json = gencmu::to_json(&result);
    invariants(&parse_json(&json).expect("the canonical result is JSON"))?;
    if let Some(dump) = dump {
        let id = case.get("id").expect("a core case ID").to_text();
        writeln!(dump.lock().unwrap(), "[{id},{json}]")
            .map_err(|error| format!("write a core dump record: {error}"))?;
    }
    let mut got = BTreeMap::new();
    got.insert("expect", string(if result.ok { "accept" } else { "reject" }));
    if result.ok {
        let verdict = match result.stages.last().and_then(|stage| stage.verdict) {
            Some(gencmu::Verdict::Unique) => string("unique"),
            Some(gencmu::Verdict::Resolved) => string("resolved"),
            Some(gencmu::Verdict::Tie) => string("tie"),
            None => Value::Null,
        };
        got.insert("verdict", verdict);
        got.insert("brackets", string(&gencmu::to_brackets(&result, false)));
    } else {
        got.insert("stage", result.error.as_ref().and_then(|error| error.stage.as_deref()).map_or(Value::Null, string));
        // A rejection pins where its stage stopped, as a position in the
        // text (tests/README.md).
        if let Some(source) = result.error.as_ref().and_then(|error| error.source.as_ref()) {
            got.insert("at", Value::Number(source.start as f64));
        }
    }
    if let Some(error) = result.error.as_ref().filter(|e| e.kind == gencmu::ParseErrorKind::Reported) {
        let verdict = match result.stages.last().and_then(|s| s.verdict) {
            Some(gencmu::Verdict::Unique) => string("unique"),
            Some(gencmu::Verdict::Resolved) => string("resolved"),
            _ => Value::Null,
        };
        got.insert("verdict", verdict);
        got.insert("error", Value::Object(vec![("kind".into(), string("reported"))]));
        got.insert("at", Value::Number(error.errors[0].source.start as f64));
    }
    if let Some(error) = result.error.as_ref().filter(|error| !error.errors.is_empty()) {
        got.insert(
            "errors",
            Value::Array(
                error
                    .errors
                    .iter()
                    .map(|report| {
                        Value::Object(vec![
                            ("stage".into(), string(&report.stage)),
                            ("code".into(), string(&report.code)),
                            ("at".into(), Value::Number(report.source.start as f64)),
                        ])
                    })
                    .collect(),
            ),
        );
    }
    got.insert(
        "warnings",
        Value::Array(
            result
                .warnings
                .iter()
                .map(|report| {
                    Value::Object(vec![
                        ("stage".into(), string(&report.stage)),
                        ("code".into(), string(&report.code)),
                        ("at".into(), Value::Number(report.source.start as f64)),
                    ])
                })
                .collect(),
        ),
    );
    // An ambiguous error pins its kind and reason, and no other error has
    // the field (tests/README.md).
    if let Some(error) = result.error.as_ref().filter(|error| error.kind == gencmu::ParseErrorKind::Ambiguous) {
        let reason = match error.reason {
            Some(gencmu::AmbiguityReason::Tie) => string("tie"),
            Some(gencmu::AmbiguityReason::ElisionOnly) => string("elision-only"),
            None => Value::Null,
        };
        got.insert(
            "error",
            Value::Object(vec![("kind".to_string(), string("ambiguous")), ("reason".to_string(), reason)]),
        );
    }
    let ties: Vec<Value> = result
        .stages
        .iter()
        .filter(|stage| stage.verdict == Some(gencmu::Verdict::Tie))
        .map(|stage| string(&stage.name))
        .collect();
    if !ties.is_empty() {
        got.insert("ties", Value::Array(ties));
    }
    if let Some(output) =
        result.stages.iter().find(|stage| stage.name == "words").and_then(|stage| stage.output.as_ref())
    {
        // Each word is written as its image (tests/README.md).
        let words = output.iter().map(|token| string(&token.image)).collect();
        got.insert("words", Value::Array(words));
    }
    Ok(got)
}

fn compare(case: &Value, got: &BTreeMap<&'static str, Value>) -> Option<String> {
    for key in ["expect", "verdict", "stage", "at", "error", "errors", "ties", "words", "brackets", "warnings"] {
        let expected = case.get(key);
        if key == "warnings" && expected.is_none() {
            continue;
        }
        let projected;
        let mut found = got.get(key);
        if key == "errors" {
            if let (Some(Value::Array(wanted)), Some(Value::Array(actual))) = (expected, found) {
                projected = Value::Array(
                    actual
                        .iter()
                        .enumerate()
                        .map(|(index, report)| {
                            if wanted.get(index).is_some_and(|pin| pin.get("stage").is_none()) {
                                if let Value::Object(fields) = report {
                                    return Value::Object(
                                        fields.iter().filter(|(key, _)| key != "stage").cloned().collect(),
                                    );
                                }
                            }
                            report.clone()
                        })
                        .collect(),
                );
                found = Some(&projected);
            }
        }
        if expected.is_none() && found.is_none() {
            continue;
        }
        if expected != found {
            let show = |value: Option<&Value>| value.map_or("nothing".to_string(), |value| format!("{value:?}"));
            return Some(format!("{key} expected {}, got {}", show(expected), show(found)));
        }
    }
    None
}

#[test]
fn the_corpus() {
    let selection =
        std::env::var_os("GENCMU_CORPUS").map_or("core".into(), |value| value.to_string_lossy().into_owned());
    let destination = std::env::var_os("GENCMU_CORE_DUMP").map(PathBuf::from);
    assert!(destination.is_none() || selection == "core", "GENCMU_CORE_DUMP requires the core corpus");
    let folders = corpus_folders(&selection).unwrap_or_else(|problem| panic!("{problem}"));
    let mut cases: Vec<Value> = folders.iter().flat_map(|folder| folder_cases(folder)).collect();
    let mut ids = HashSet::new();
    let repeated: Vec<&str> =
        cases.iter().filter_map(|case| case.get("id").and_then(Value::str)).filter(|id| !ids.insert(*id)).collect();
    assert!(repeated.is_empty(), "ids that more than one corpus case has: {repeated:?}");
    if selection == "core" {
        let list = fs::read_to_string(repository().join("tests/core.txt")).expect("tests/core.txt");
        let listed_ids = || list.lines().filter(|line| !line.trim().is_empty());
        let core: HashSet<&str> = listed_ids().collect();
        if destination.is_some() {
            assert_eq!(core.len(), listed_ids().count(), "tests/core.txt contains duplicate IDs");
            assert!(
                cases.iter().all(|case| case.get("id").and_then(Value::str).is_some_and(|id| !id.trim().is_empty())),
                "every corpus case requires an ID for a core dump"
            );
        }
        cases.retain(|case| case.get("id").and_then(Value::str).is_some_and(|id| core.contains(id)));
        assert_eq!(cases.len(), core.len(), "every id of core.txt names a case of tests/corpus/");
    }
    // With no case selected, as for an empty core.txt, the test would pass
    // without running one.
    assert!(!cases.is_empty(), "the corpus selects no case");
    if destination.is_some() {
        fn id(case: &Value) -> &str {
            case.get("id").and_then(Value::str).expect("a core case ID")
        }
        cases.sort_by(|left, right| id(left).cmp(id(right)));
    } else {
        // The longest texts first, so that the pool is not left waiting on one.
        cases.sort_by_key(|case| std::cmp::Reverse(case.get("text").and_then(Value::str).map_or(0, str::len)));
    }
    // A count of workers from the environment is 1 or more. With none, no
    // case would run.
    let workers = std::env::var("GENCMU_CORPUS_WORKERS")
        .ok()
        .map(|n| {
            n.parse::<usize>()
                .ok()
                .filter(|&n| n > 0)
                .unwrap_or_else(|| panic!("GENCMU_CORPUS_WORKERS is {n:?}, not a count of 1 or more"))
        })
        .unwrap_or_else(|| std::thread::available_parallelism().map_or(1, |n| n.get().saturating_sub(1).max(1)));
    assert!(destination.is_none() || workers == 1, "GENCMU_CORE_DUMP requires one worker");
    let workers = workers.min(cases.len());
    let dump = destination.map(|path| CoreDump::new(path).expect("create the temporary core dump"));
    let driver = select(49).expect("the format 49 driver");
    let started = std::time::Instant::now();
    let cases = Arc::new(cases);
    let next = Arc::new(AtomicUsize::new(0));
    let pipelines: Arc<Mutex<HashMap<String, Arc<gencmu::Pipeline>>>> = Arc::default();
    let failures: Arc<Mutex<Vec<String>>> = Arc::default();
    let threads: Vec<_> = (0..workers)
        .map(|_| {
            let (cases, next, pipelines, failures) = (cases.clone(), next.clone(), pipelines.clone(), failures.clone());
            let writer = dump.as_ref().map(|dump| dump.writer.clone());
            std::thread::spawn(move || loop {
                let index = next.fetch_add(1, Ordering::Relaxed);
                let Some(case) = cases.get(index) else { break };
                let id = case.get("id").and_then(Value::str).unwrap_or("?");
                let name = case.get("pipeline").and_then(Value::str).expect("a pipeline");
                let pipeline = {
                    let mut pipelines = pipelines.lock().unwrap();
                    pipelines
                        .entry(name.to_string())
                        .or_insert_with(|| Arc::new(driver.load_bundled(name).expect("a bundled pipeline")))
                        .clone()
                };
                let problem = match std::panic::catch_unwind(|| outcome(&pipeline, case, writer.as_deref())) {
                    Ok(Ok(got)) => compare(case, &got),
                    Ok(Err(problem)) => Some(problem),
                    Err(panic) => Some(format!(
                        "crashed: {}",
                        panic
                            .downcast_ref::<String>()
                            .map(String::as_str)
                            .or(panic.downcast_ref::<&str>().copied())
                            .unwrap_or("?")
                    )),
                };
                if let Some(problem) = problem {
                    failures.lock().unwrap().push(format!("{id} ({name}): {problem}"));
                }
            })
        })
        .collect();
    for thread in threads {
        thread.join().expect("a worker");
    }
    let failures = failures.lock().unwrap();
    eprintln!(
        "corpus: {} cases on {workers} threads in {:?}, {} differ",
        cases.len(),
        started.elapsed(),
        failures.len()
    );
    let shown: Vec<&String> = failures.iter().take(40).collect();
    assert!(
        failures.is_empty(),
        "{} of {} cases differ:\n{}",
        failures.len(),
        cases.len(),
        shown.iter().map(|s| s.as_str()).collect::<Vec<_>>().join("\n")
    );
    if let Some(dump) = dump {
        dump.finish().expect("publish the core dump");
    }
}

mod notation_boundary {
    use super::{parse_json, repository, select, Value};
    use gencmu::{to_json, ErrorKind, ParseOptions};

    const MAIN: &str = "main.md";
    const DOCUMENT: &str = r#"~~~jbogenbau
%stage main
%ambiguity-resolution greedy
%rule text "a"
~~~
"#;
    const BOOTSTRAP: &str = "data/preparsed/gencmu.json";
    const NOTATION_PATH: &str = "grammars/gencmu/jbogenbau/pipeline.md";

    fn member_mut<'a>(value: &'a mut Value, name: &str) -> &'a mut Value {
        let Value::Object(members) = value else { panic!("{name} needs an object") };
        &mut members.iter_mut().find(|(key, _)| key == name).unwrap_or_else(|| panic!("missing {name}")).1
    }

    #[test]
    fn format_49_matches_the_unversioned_loader() {
        let sources = [(MAIN, DOCUMENT)];
        let options = ParseOptions::default();
        let versioned = select(49).unwrap().load_sources(sources, MAIN).unwrap().parse("a", &options).unwrap();
        let unversioned = gencmu::load_pipeline_sources(sources, MAIN).unwrap().parse("a", &options).unwrap();
        assert!(versioned.ok, "{}", to_json(&versioned));
        assert_eq!(to_json(&versioned), to_json(&unversioned));
    }

    #[test]
    fn format_49_rejects_a_foreign_bootstrap_dom() {
        let driver = select(49).unwrap();
        let text = std::fs::read_to_string(repository().join(BOOTSTRAP)).expect("the repository bootstrap");
        let mut bootstrap = parse_json(&text).expect("the bootstrap is JSON");
        assert_eq!(bootstrap.get("format").and_then(Value::number), Some(49.0));
        let round_trip = bootstrap.to_text();
        let control = driver.load_sources([(MAIN, DOCUMENT), (BOOTSTRAP, &round_trip)], MAIN).unwrap();
        let result = control.parse("a", &ParseOptions::default()).unwrap();
        assert!(result.ok, "{}", to_json(&result));

        let entry = member_mut(member_mut(&mut bootstrap, "documents"), NOTATION_PATH);
        let dom = member_mut(entry, "dom");
        *dom = parse_json(r#"{"format":50,"rules":[],"directives":[],"constants":[]}"#).unwrap();
        let foreign = bootstrap.to_text();
        let Err(error) = driver.load_sources([(MAIN, DOCUMENT), (BOOTSTRAP, &foreign)], MAIN) else {
            panic!("the loader accepted a foreign bootstrap DOM");
        };
        assert_eq!(error.kind, ErrorKind::Grammar, "{error}");
        assert_eq!(error.document.as_deref(), Some(BOOTSTRAP), "{error}");
        assert!(error.message.contains(&format!("the bootstrap's DOM of {NOTATION_PATH} is malformed")), "{error}");
    }

    #[test]
    fn unsupported_formats_fail_at_selection() {
        for version in [51, 50] {
            assert!(matches!(select(version), Err(ErrorKind::Usage)), "unsupported notation format {version}");
        }
    }
}

/// The corpus runner refuses the canonical result of a case once it breaks
/// any part of the invariants: each shared mutant (tests/README.md, "Result
/// mutants").
#[test]
fn the_corpus_runner_refuses_a_result_that_breaks_an_invariant() {
    for (mutant, case) in common::result_mutants() {
        let name = mutant.get("name").and_then(Value::str).unwrap_or("").to_string();
        let json = common::engine_case_result(&case);
        assert_eq!(invariants(&json), Ok(()), "{name}");
        assert!(invariants(&common::apply_mutant(&json, &mutant)).is_err(), "{name}");
    }
}

/// The corpus runner refuses the error elision-witness-lost, and a check
/// that loses its witness. The check of `le sutra tavla` runs in lojban/cll,
/// since the ranking chooses the fragment (grammars/lojban/cll/syntax.md), and a
/// private switch loses its witness after recognition.
#[test]
fn the_corpus_runner_refuses_the_error_elision_witness_lost() {
    let pipeline = gencmu::load_pipeline("lojban/cll").expect("lojban/cll");
    let case = parse_json(r#"{"pipeline": "lojban/cll", "text": "le sutra tavla"}"#).unwrap();
    let clean = outcome(&pipeline, &case, None).expect("a clean outcome");
    assert_eq!(clean.get("verdict"), Some(&string("resolved")));
    let (_, checks) = gencmu::tools::with_elision_checks(|| outcome(&pipeline, &case, None));
    assert!(checks.is_empty(), "the outcome reads its own checks");
    for loss in [gencmu::tools::Loss::Roots, gencmu::tools::Loss::Count] {
        let lost = gencmu::tools::losing_witness(loss, || outcome(&pipeline, &case, None));
        let problem = lost.expect_err("the runner refuses it");
        assert!(problem.contains("elision-witness-lost"), "{problem}");
    }
}

#[test]
fn corpus_comparison_ignores_object_member_order_and_preserves_array_order() {
    let got = BTreeMap::from([
        ("error", parse_json(r#"{"kind":"ambiguous","reason":"tie"}"#).unwrap()),
        ("ties", parse_json(r#"["a","b"]"#).unwrap()),
    ]);
    let case = parse_json(r#"{"ties":["a","b"],"error":{"reason":"tie","kind":"ambiguous"}}"#).unwrap();
    assert_eq!(compare(&case, &got), None);
    for text in [
        r#"{"ties":["b","a"],"error":{"reason":"tie","kind":"ambiguous"}}"#,
        r#"{"ties":["a","b"],"error":{"reason":"other","kind":"ambiguous"}}"#,
        r#"{"ties":["a","b"],"error":{"kind":"ambiguous"}}"#,
    ] {
        assert!(compare(&parse_json(text).unwrap(), &got).is_some());
    }
    assert_eq!(
        parse_json(r#"{"nested":{"a":1,"b":2},"other":true}"#).unwrap(),
        parse_json(r#"{"other":true,"nested":{"b":2,"a":1}}"#).unwrap()
    );
}

#[test]
fn diagnostic_projection_pins_codes_and_optional_warnings() {
    let case =
        parse_json(r#"{"id":"projection","pipeline":"main","grammar":"%rule text \"a\" %error \"bad\"","text":"a"}"#)
            .unwrap();
    let (documents, path) = common::case_documents(&case);
    let p = gencmu::load_pipeline_sources(documents, &path).unwrap();
    let got = outcome(&p, &case, None).unwrap();
    assert_eq!(got.get("at"), Some(&Value::Number(0.0)));
    assert_eq!(got.get("verdict"), Some(&string("unique")));
    assert_eq!(got.get("errors"), Some(&parse_json(r#"[{"stage":"main","code":"text","at":0}]"#).unwrap()));
    let mut expected =
        Value::Object(got.iter().filter(|(k, _)| **k != "warnings").map(|(k, v)| (k.to_string(), v.clone())).collect());
    assert!(compare(&expected, &got).is_none());
    if let Value::Object(fields) = &mut expected {
        fields.push(("warnings".into(), Value::Array(vec![Value::Null])));
    }
    assert!(compare(&expected, &got).is_some());
}

#[test]
fn diagnostic_projection_keeps_raising_stages_on_rejections() {
    // Tests, Corpus cases: every error ending can pin an earlier raising stage.
    let source = "```jbogenbau\n%stage before\n%ambiguity-resolution greedy\n%rule text bad\n%rule bad \"a\"\n%error \"earlier\"\n%emits $ :: Word\n%stage last\n%ambiguity-resolution greedy\n%rule text B\n```\n";
    let pipeline = gencmu::load_pipeline_sources([("p.md", source)], "p.md").unwrap();
    let case = parse_json(r#"{"text":"a"}"#).unwrap();
    let got = outcome(&pipeline, &case, None).unwrap();
    assert_eq!(got.get("errors"), Some(&parse_json(r#"[{"stage":"before","code":"bad","at":0}]"#).unwrap()));
    let base = Value::Object(got.iter().map(|(key, value)| (key.to_string(), value.clone())).collect());
    assert!(compare(&base, &got).is_none());
    let unqualified = parse_json(&base.to_text().replace("\"stage\":\"before\",", "")).unwrap();
    assert!(compare(&unqualified, &got).is_none());
    let wrong = parse_json(&base.to_text().replace("\"stage\":\"before\"", "\"stage\":\"last\"")).unwrap();
    assert!(compare(&wrong, &got).is_some());
}
