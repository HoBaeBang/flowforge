// Java/Kotlin 소스코드 기본 파서
// 정규식 기반으로 클래스, 어노테이션, 메서드, 필드 추출

use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// 블록 주석 제거 (/* ... */ 및 /** ... */, 줄바꿈만 보존하여 라인번호 유지)
fn strip_block_comments(source: &str) -> String {
    let mut result = String::with_capacity(source.len());
    let mut chars = source.chars().peekable();
    while let Some(ch) = chars.next() {
        if ch == '/' {
            if chars.peek() == Some(&'*') {
                chars.next(); // '*' 소비
                // */ 까지 건너뜀, 줄바꿈만 보존
                while let Some(c) = chars.next() {
                    if c == '*' && chars.peek() == Some(&'/') {
                        chars.next(); // '/' 소비
                        break;
                    }
                    if c == '\n' { result.push('\n'); }
                }
            } else {
                result.push(ch);
            }
        } else {
            result.push(ch);
        }
    }
    result
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ParsedClass {
    pub name: String,
    pub package: String,
    pub class_path: Option<String>,  // HTTP 기본 경로 (@RequestMapping 등)
    pub annotations: Vec<String>,
    pub node_type: String,       // controller, service, repository, entity, etc.
    pub methods: Vec<ParsedMethod>,
    pub injected_fields: Vec<InjectedField>,
    pub interfaces: Vec<String>,  // implements
    pub superclass: Option<String>, // extends
    pub file_path: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ParsedMethod {
    pub name: String,
    pub return_type: String,
    pub params: Vec<String>,
    pub annotations: Vec<String>,
    pub http_method: Option<String>,  // GET, POST, PUT, DELETE, PATCH
    pub path: Option<String>,
    pub visibility: String,  // public, private, protected
    pub line_number: usize,  // 소스 내 줄번호 (0이면 미확인)
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct InjectedField {
    pub field_type: String,
    pub field_name: String,
    pub annotation: String,  // @Autowired, @Inject
}


#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DependencyEdge {
    pub from: String,   // 클래스명
    pub to: String,     // 클래스명
    pub edge_type: String, // dependency, implements, extends, conditional
    pub label: Option<String>,
}

/// Java/Kotlin 소스코드에서 패키지명 추출
/// Kotlin은 세미콜론 없이 패키지 선언 가능하므로 세미콜론을 선택적으로 처리
fn extract_package(source: &str) -> String {
    let re = Regex::new(r"(?m)^package\s+([\w.]+)\s*;?").unwrap();
    re.captures(source)
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().to_string())
        .unwrap_or_default()
}

/// Java/Kotlin 소스코드에서 어노테이션 목록 추출
fn extract_class_annotations(source: &str) -> Vec<String> {
    // 전체 어노테이션 문자열 보존 (괄호 내용 포함, 1단계 중첩 괄호 지원)
    let re = Regex::new(r"(@[\w]+(?:\((?:[^()]*|\([^)]*\))*\))?)").unwrap();
    // 블록 주석 제거 후 클래스 선언 위치 찾기
    let stripped = strip_block_comments(source);
    let class_pos = stripped.find("class ")
        .or_else(|| stripped.find("interface "))
        .or_else(|| stripped.find("enum "))
        .or_else(|| stripped.find("object "))
        .unwrap_or(stripped.len());
    // 주석 제거된 소스에서 어노테이션 추출
    let before_class = &stripped[..class_pos];

    re.captures_iter(before_class)
        .map(|c| c.get(1).unwrap().as_str().to_string())
        .collect()
}

/// 어노테이션으로 노드 타입 분류
fn classify_node_type(annotations: &[String], class_name: &str) -> String {
    let ann_set: Vec<&str> = annotations.iter().map(|a| a.as_str()).collect();

    if ann_set.iter().any(|a| a.starts_with("@RestController") || a.starts_with("@Controller")) {
        return "controller".to_string();
    }
    if ann_set.iter().any(|a| *a == "@Service" || a.starts_with("@Service(")) {
        return "service".to_string();
    }
    if ann_set.iter().any(|a| *a == "@Repository" || a.starts_with("@Repository(")) || class_name.ends_with("Repository") {
        return "repository".to_string();
    }
    if ann_set.iter().any(|a| *a == "@Entity" || a.starts_with("@Entity(")) {
        return "entity".to_string();
    }
    if ann_set.iter().any(|a| a.starts_with("@Configuration")) {
        return "configuration".to_string();
    }
    if ann_set.iter().any(|a| *a == "@Component" || a.starts_with("@Component(")) && (class_name.ends_with("Filter") || class_name.ends_with("Interceptor")) {
        return "middleware".to_string();
    }
    if ann_set.iter().any(|a| *a == "@Aspect" || a.starts_with("@Aspect(")) {
        return "middleware".to_string();
    }
    // @Component (Filter/Interceptor 아닌 경우 service로 처리)
    if ann_set.iter().any(|a| *a == "@Component" || a.starts_with("@Component(")) {
        return "service".to_string();
    }
    // 기본값: 클래스 이름 기반 추론
    if class_name.contains("Controller") { return "controller".to_string(); }
    if class_name.contains("Service") { return "service".to_string(); }
    if class_name.contains("Repository") || class_name.contains("Dao") { return "repository".to_string(); }
    if class_name.contains("Config") { return "configuration".to_string(); }
    if class_name.ends_with("Filter") || class_name.ends_with("Interceptor") || class_name.ends_with("Middleware") { return "middleware".to_string(); }

    "undefined".to_string()
}

/// HTTP 메서드 어노테이션 감지
fn extract_http_method(annotations: &[String]) -> Option<String> {
    for ann in annotations {
        if ann.starts_with("@GetMapping")    { return Some("GET".to_string()); }
        if ann.starts_with("@PostMapping")   { return Some("POST".to_string()); }
        if ann.starts_with("@PutMapping")    { return Some("PUT".to_string()); }
        if ann.starts_with("@DeleteMapping") { return Some("DELETE".to_string()); }
        if ann.starts_with("@PatchMapping")  { return Some("PATCH".to_string()); }
        if ann.starts_with("@RequestMapping") {
            if ann.contains("RequestMethod.POST") || ann.contains("method = POST") { return Some("POST".to_string()); }
            if ann.contains("RequestMethod.PUT") || ann.contains("method = PUT") { return Some("PUT".to_string()); }
            if ann.contains("RequestMethod.DELETE") || ann.contains("method = DELETE") { return Some("DELETE".to_string()); }
            if ann.contains("RequestMethod.PATCH") || ann.contains("method = PATCH") { return Some("PATCH".to_string()); }
            return Some("GET".to_string());
        }
    }
    None
}

/// HTTP 경로 어노테이션에서 경로 문자열 추출
fn extract_http_path(annotations: &[String]) -> Option<String> {
    let re = Regex::new(r#"@(?:Get|Post|Put|Delete|Patch|Request)Mapping\s*\(\s*(?:value\s*=\s*)?["']([^"']+)["']"#).unwrap();
    for ann in annotations {
        if let Some(cap) = re.captures(ann) {
            return Some(cap.get(1).unwrap().as_str().to_string());
        }
    }
    None
}

/// Java 메서드 목록 추출
fn extract_methods(source: &str) -> Vec<ParsedMethod> {
    let mut methods = Vec::new();

    // public/protected 메서드 추출 (간단한 패턴)
    let method_re = Regex::new(
        r"(?m)((?:@\w+(?:\((?:[^()]*|\([^)]*\))*\))?\s*)+)?\s*(public|protected|private)\s+(?:static\s+)?(?:final\s+)?([\w<>\[\],\s]+?)\s+(\w+)\s*\(([^)]*)\)"
    ).unwrap();

    for cap in method_re.captures_iter(source) {
        let annotations_str = cap.get(1).map(|m| m.as_str()).unwrap_or("");
        let visibility = cap.get(2).map(|m| m.as_str()).unwrap_or("public").to_string();
        let return_type = cap.get(3).map(|m| m.as_str().trim()).unwrap_or("void").to_string();
        let name = cap.get(4).map(|m| m.as_str()).unwrap_or("").to_string();
        let params_str = cap.get(5).map(|m| m.as_str()).unwrap_or("");

        // 생성자, 어노테이션 메서드 제외
        if name.is_empty() || name.starts_with(char::is_uppercase) { continue; }
        // 흔한 키워드 제외
        if ["class", "interface", "enum", "new", "return"].contains(&name.as_str()) { continue; }

        let ann_re = Regex::new(r"(@[\w]+(?:\((?:[^()]*|\([^)]*\))*\))?)").unwrap();
        let annotations: Vec<String> = ann_re.captures_iter(annotations_str)
            .map(|c| c.get(1).unwrap().as_str().to_string())
            .collect();

        let http_method = extract_http_method(&annotations);
        let path = extract_http_path(&annotations);

        let match_offset = cap.get(0).map(|m| m.start()).unwrap_or(0);
        let line_number = source[..match_offset].chars().filter(|&c| c == '\n').count() + 1;

        let params: Vec<String> = params_str.split(',')
            .map(|p| p.trim().to_string())
            .filter(|p| !p.is_empty())
            .collect();

        methods.push(ParsedMethod {
            name,
            return_type,
            params,
            annotations,
            http_method,
            path,
            visibility,
            line_number,
        });
    }

    methods
}

/// Kotlin fun 키워드 기반 메서드 추출
/// 패턴: fun methodName(param: Type, ...): ReturnType
fn extract_kotlin_methods(source: &str) -> Vec<ParsedMethod> {
    let mut methods = Vec::new();

    // fun 키워드로 시작하는 메서드 선언 추출
    let method_re = Regex::new(
        r"(?m)((?:@\w+(?:\((?:[^()]*|\([^)]*\))*\))?\s*)+)?\s*(fun)\s+(\w+)\s*\(([^)]*)\)(?:\s*:\s*([\w<>?,\s]+))?"
    ).unwrap();

    for cap in method_re.captures_iter(source) {
        let annotations_str = cap.get(1).map(|m| m.as_str()).unwrap_or("");
        let name = cap.get(3).map(|m| m.as_str()).unwrap_or("").to_string();
        let params_str = cap.get(4).map(|m| m.as_str()).unwrap_or("");
        // 반환 타입 미지정 시 Unit (Kotlin 기본 반환 타입)
        let return_type = cap.get(5)
            .map(|m| m.as_str().trim().to_string())
            .unwrap_or_else(|| "Unit".to_string());

        if name.is_empty() { continue; }
        // Kotlin 제어 흐름 키워드를 메서드명으로 오인하지 않도록 제외
        if ["if", "for", "while", "when"].contains(&name.as_str()) { continue; }

        let ann_re = Regex::new(r"(@[\w]+(?:\((?:[^()]*|\([^)]*\))*\))?)").unwrap();
        let annotations: Vec<String> = ann_re.captures_iter(annotations_str)
            .map(|c| c.get(1).unwrap().as_str().to_string())
            .collect();

        let http_method = extract_http_method(&annotations);
        let path = extract_http_path(&annotations);

        let match_offset = cap.get(0).map(|m| m.start()).unwrap_or(0);
        let line_number = source[..match_offset].chars().filter(|&c| c == '\n').count() + 1;

        // Kotlin 파라미터: 전체 파라미터 문자열 유지 (이전: 타입만 추출)
        let params: Vec<String> = params_str.split(',')
            .map(|p| {
                let trimmed = p.trim();
                trimmed.to_string()
            })
            .filter(|p| !p.is_empty())
            .collect();

        methods.push(ParsedMethod {
            name,
            return_type,
            params,
            annotations,
            http_method,
            path,
            visibility: "public".to_string(),
            line_number,
        });
    }

    methods
}

/// Kotlin 생성자 파라미터 기반 의존성 주입 추출
/// Kotlin에서 의존성은 주로 생성자 파라미터로 주입됨
/// 예: class OrderController(private val orderService: OrderService)
fn extract_kotlin_constructor_deps(source: &str) -> Vec<InjectedField> {
    let mut fields = Vec::new();

    // val/var 키워드를 포함한 생성자 파라미터 패턴 추출
    let re = Regex::new(
        r"(?:private|protected|internal)?\s*(?:val|var)\s+(\w+)\s*:\s*([\w<>?,\s]+)"
    ).unwrap();

    // 첫 번째 중괄호 이전(클래스 헤더)만 검사하여 생성자 파라미터만 추출
    let class_header = source.find('{').map(|pos| &source[..pos]).unwrap_or(source);

    for cap in re.captures_iter(class_header) {
        let field_name = cap.get(1).unwrap().as_str().to_string();
        // 제네릭 타입 파라미터를 제거하고 기본 타입명만 추출
        let field_type = cap.get(2).unwrap().as_str().trim()
            .split('<').next().unwrap_or("").trim().to_string();
        if !field_type.is_empty() {
            fields.push(InjectedField {
                field_type,
                field_name,
                // Kotlin 생성자 주입은 @Autowired와 동등하게 처리
                annotation: "@Autowired".to_string(),
            });
        }
    }

    fields
}

/// @Autowired, @Inject 필드 추출 (Java 전용)
fn extract_injected_fields(source: &str) -> Vec<InjectedField> {
    let mut fields = Vec::new();

    let re = Regex::new(
        r"@(Autowired|Inject|Resource)\s*(?:private|protected|public)?\s+([\w<>?,\s]+?)\s+(\w+)\s*;"
    ).unwrap();

    for cap in re.captures_iter(source) {
        let annotation = format!("@{}", cap.get(1).unwrap().as_str());
        let raw_type = cap.get(2).unwrap().as_str().trim().to_string();
        let field_type = raw_type.split('<').next().unwrap_or(&raw_type).trim().to_string();
        if field_type.is_empty() { continue; }
        let field_name = cap.get(3).unwrap().as_str().to_string();
        fields.push(InjectedField { field_type, field_name, annotation });
    }

    // 생성자 주입도 감지 (final 필드 + @RequiredArgsConstructor)
    let final_re = Regex::new(r"private\s+final\s+([\w<>?,\s]+?)\s+(\w+)\s*;").unwrap();
    for cap in final_re.captures_iter(source) {
        let raw_type = cap.get(1).unwrap().as_str().trim().to_string();
        // 제네릭 제거: List<UserService> → List (의존성 탐색용으로 첫 번째 타입 파라미터 사용)
        let field_type = if raw_type.contains('<') {
            raw_type.split('<').next().unwrap_or(&raw_type).trim().to_string()
        } else {
            raw_type.clone()
        };
        // 기본 타입(소문자 시작) 제외
        if field_type.is_empty() || field_type.chars().next().map(|c| c.is_lowercase()).unwrap_or(true) {
            continue;
        }
        let field_name = cap.get(2).unwrap().as_str().to_string();
        fields.push(InjectedField {
            field_type,
            field_name,
            annotation: "@RequiredArgsConstructor".to_string()
        });
    }

    fields
}

/// 클래스명 추출 (Java/Kotlin 공통)
/// Kotlin의 data class, sealed class, open class, abstract class, object 포함
fn extract_class_name(source: &str) -> Option<String> {
    let stripped = strip_block_comments(source);
    let re = Regex::new(
        r"(?:public\s+|protected\s+|private\s+)?(?:abstract\s+|final\s+)?(?:data\s+|sealed\s+|open\s+)?(?:class|interface|enum|record|object)\s+(\w+)"
    ).unwrap();
    re.captures(&stripped)
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().to_string())
}

/// implements 목록 추출
fn extract_interfaces(source: &str) -> Vec<String> {
    let re = Regex::new(r"implements\s+([\w,\s<>]+?)(?:\{|extends)").unwrap();
    re.captures(source)
        .and_then(|c| c.get(1))
        .map(|m| {
            m.as_str().split(',')
                .map(|s| s.trim().split('<').next().unwrap_or("").trim().to_string())
                .filter(|s| !s.is_empty())
                .collect()
        })
        .unwrap_or_default()
}

/// extends 추출
fn extract_superclass(source: &str) -> Option<String> {
    let re = Regex::new(r"extends\s+([\w]+)(?:\s|<|\{)").unwrap();
    re.captures(source)
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().to_string())
}

/// Java/Kotlin 파일 하나를 파싱하여 ParsedClass 반환
/// 확장자(.kt, .kts)로 Kotlin 여부를 판단하여 적절한 파서 분기 적용
pub fn parse_source_file(file_path: &str, source: &str) -> Option<ParsedClass> {
    let is_kotlin = file_path.ends_with(".kt") || file_path.ends_with(".kts");

    let name = extract_class_name(source)?;
    let package = extract_package(source);
    let annotations = extract_class_annotations(source);
    let node_type = classify_node_type(&annotations, &name);

    // 언어별 메서드 및 의존성 추출 분기
    let (methods, injected_fields) = if is_kotlin {
        (
            extract_kotlin_methods(source),
            extract_kotlin_constructor_deps(source),
        )
    } else {
        (
            extract_methods(source),
            extract_injected_fields(source),
        )
    };

    let interfaces = extract_interfaces(source);
    let superclass = extract_superclass(source);

    let class_path = extract_http_path(&annotations);

    Some(ParsedClass {
        name,
        package,
        class_path,
        annotations,
        node_type,
        methods,
        injected_fields,
        interfaces,
        superclass,
        file_path: file_path.to_string(),
    })
}

/// 하위 호환성을 위한 alias - 프론트엔드 API 변경 없이 Kotlin도 처리
pub fn parse_java_file(file_path: &str, source: &str) -> Option<ParsedClass> {
    parse_source_file(file_path, source)
}

/// 파싱된 클래스들로부터 의존 관계 엣지 생성
pub fn build_dependency_edges(classes: &[ParsedClass]) -> Vec<DependencyEdge> {
    let mut edges = Vec::new();
    let class_names: HashMap<&str, &ParsedClass> = classes.iter()
        .map(|c| (c.name.as_str(), c))
        .collect();

    for class in classes {
        // @Autowired 의존 관계
        for field in &class.injected_fields {
            if class_names.contains_key(field.field_type.as_str()) {
                edges.push(DependencyEdge {
                    from: class.name.clone(),
                    to: field.field_type.clone(),
                    edge_type: "dependency".to_string(),
                    label: Some(field.annotation.clone()),
                });
            }
        }

        // implements 관계
        for iface in &class.interfaces {
            if class_names.contains_key(iface.as_str()) {
                edges.push(DependencyEdge {
                    from: class.name.clone(),
                    to: iface.clone(),
                    edge_type: "implements".to_string(),
                    label: Some("implements".to_string()),
                });
            }
        }

        // extends 관계
        if let Some(ref superclass) = class.superclass {
            if class_names.contains_key(superclass.as_str()) {
                edges.push(DependencyEdge {
                    from: class.name.clone(),
                    to: superclass.clone(),
                    edge_type: "extends".to_string(),
                    label: Some("extends".to_string()),
                });
            }
        }
    }

    edges
}

/// 순환 의존 감지
pub fn detect_circular_deps(edges: &[DependencyEdge]) -> Vec<(String, String)> {
    let mut circular = Vec::new();

    for edge in edges {
        // A→B 가 있고 B→A 도 있으면 순환
        let reverse = edges.iter().any(|e| {
            e.from == edge.to && e.to == edge.from && e.edge_type == "dependency"
        });
        if reverse {
            let pair = if edge.from < edge.to {
                (edge.from.clone(), edge.to.clone())
            } else {
                (edge.to.clone(), edge.from.clone())
            };
            if !circular.contains(&pair) {
                circular.push(pair);
            }
        }
    }

    circular
}
