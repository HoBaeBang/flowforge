// FlowForge 코드 생성기
// FlowNodeData → Java/Kotlin 소스코드 변환

import type { FlowNodeData, MethodInfo } from "@/types";
import type { Edge } from "@xyflow/react";
import type { FlowNode } from "@/store";

// ─── 언어별 생성 전략 ─────────────────────────────────────────

export type Language = "java" | "kotlin";

// ─── Java 코드 생성 ──────────────────────────────────────────

function generateJavaAnnotations(node: FlowNodeData): string[] {
  const existing = (node.annotations ?? []).filter(Boolean);
  if (existing.length > 0) return existing;

  // 노드 타입으로부터 기본 어노테이션 추론
  const defaults: Record<string, string[]> = {
    controller:    ["@RestController", "@RequestMapping(\"/api\")"],
    service:       ["@Service"],
    repository:    ["@Repository"],
    entity:        ["@Entity", "@Table(name = \"table_name\")"],
    middleware:    ["@Component"],
    configuration: ["@Configuration"],
    interface:     [],
    abstractClass: [],
    database:      [],
    externalApi:   ["@Component"],
    messageBroker: ["@Component"],
    cache:         ["@Component"],
  };

  return defaults[node.nodeType] ?? [];
}

function generateJavaMethod(method: MethodInfo, _nodeType: string): string {
  const annotations = method.annotations.length > 0
    ? method.annotations.map((a) => `    ${a}\n`).join("")
    : "";

  const params = method.params.length > 0
    ? method.params.map((p, i) => `${p} param${i + 1}`).join(", ")
    : "";

  const returnType = method.returnType || "void";
  const isVoid = returnType === "void";

  const body = isVoid
    ? "        // TODO: 구현 필요\n"
    : `        // TODO: 구현 필요\n        return null;\n`;

  return `${annotations}    public ${returnType} ${method.name}(${params}) {\n${body}    }`;
}

function generateJavaClass(node: FlowNodeData, edges: Edge[], allNodes: FlowNode[]): string {
  const annotations = generateJavaAnnotations(node);
  const packageName = node.packageName || "com.example";

  // 의존성 주입 필드 (엣지로부터 생성)
  const dependencies = edges
    .filter((e) => e.source === node.label)
    .map((e) => {
      const targetNode = allNodes.find((n) => n.id === e.target);
      if (!targetNode) return null;
      const typeName = targetNode.data.label;
      const fieldName = typeName.charAt(0).toLowerCase() + typeName.slice(1);
      return `    private final ${typeName} ${fieldName};`;
    })
    .filter(Boolean)
    .join("\n");

  // 어노테이션 블록
  const annotationBlock = annotations.map((a) => a).join("\n");

  // 클래스 키워드 선택
  const classKeyword =
    node.nodeType === "interface" ? "interface" :
    node.nodeType === "abstractClass" ? "abstract class" :
    "class";

  // Lombok @RequiredArgsConstructor (의존성이 있는 경우)
  const lombokAnnotation = dependencies ? "@RequiredArgsConstructor\n" : "";

  // 메서드 목록
  const nodeMethods = node.methods ?? [];
  const methods = nodeMethods.length > 0
    ? "\n" + nodeMethods.map((m) => generateJavaMethod(m, node.nodeType)).join("\n\n") + "\n"
    : "";

  return `package ${packageName};

${generateJavaImports(node, !!dependencies)}
/**
 * ${node.label}
 * FlowForge에 의해 생성됨
 */
${annotationBlock}
${lombokAnnotation}public ${classKeyword} ${node.label} {
${dependencies ? dependencies + "\n" : ""}${methods}}
`;
}

function generateJavaImports(node: FlowNodeData, hasLombok: boolean): string {
  const imports = new Set<string>();

  if (node.nodeType === "controller") {
    imports.add("import org.springframework.web.bind.annotation.*;");
    imports.add("import org.springframework.http.ResponseEntity;");
  }
  if (node.nodeType === "service") {
    imports.add("import org.springframework.stereotype.Service;");
    imports.add("import org.springframework.transaction.annotation.Transactional;");
  }
  if (node.nodeType === "repository") {
    imports.add("import org.springframework.stereotype.Repository;");
    imports.add("import org.springframework.data.jpa.repository.JpaRepository;");
  }
  if (node.nodeType === "entity") {
    imports.add("import jakarta.persistence.*;");
  }
  if (node.nodeType === "configuration") {
    imports.add("import org.springframework.context.annotation.Configuration;");
    imports.add("import org.springframework.context.annotation.Bean;");
  }
  if (hasLombok) {
    imports.add("import lombok.RequiredArgsConstructor;");
  }

  return Array.from(imports).join("\n");
}

// ─── Kotlin 코드 생성 ─────────────────────────────────────────

function generateKotlinClass(node: FlowNodeData, edges: Edge[], allNodes: FlowNode[]): string {
  const packageName = node.packageName || "com.example";

  const annotations = generateJavaAnnotations(node);
  const annotationBlock = annotations.join("\n");

  // 생성자 매개변수로 의존성 주입 (Kotlin 스타일)
  const constructorParams = edges
    .filter((e) => e.source === node.label)
    .map((e) => {
      const targetNode = allNodes.find((n) => n.id === e.target);
      if (!targetNode) return null;
      const typeName = targetNode.data.label;
      const fieldName = typeName.charAt(0).toLowerCase() + typeName.slice(1);
      return `    private val ${fieldName}: ${typeName}`;
    })
    .filter(Boolean)
    .join(",\n");

  const classKeyword =
    node.nodeType === "interface" ? "interface" :
    node.nodeType === "abstractClass" ? "abstract class" :
    "class";

  const constructor = constructorParams
    ? `(\n${constructorParams}\n)`
    : "";

  const methods = node.methods
    .map((m) => {
      const params = m.params.map((p, i) => `param${i + 1}: ${p}`).join(", ");
      const returnType = m.returnType && m.returnType !== "void" ? ": ${m.returnType}" : "";
      const body = m.returnType === "void" ? "        // TODO: 구현 필요" : "        TODO(\"구현 필요\")";
      return `    fun ${m.name}(${params})${returnType} {\n${body}\n    }`;
    })
    .join("\n\n");

  return `package ${packageName}

/**
 * ${node.label}
 * FlowForge에 의해 생성됨
 */
${annotationBlock}
${classKeyword} ${node.label}${constructor} {

${methods}
}
`;
}

// ─── 메인 코드 생성 함수 ─────────────────────────────────────

export function generateCode(
  node: FlowNodeData,
  language: Language,
  edges: Edge[],
  allNodes: FlowNode[]
): string {
  if (language === "kotlin") {
    return generateKotlinClass(node, edges, allNodes);
  }
  return generateJavaClass(node, edges, allNodes);
}

// ─── AST Diff 기반 코드 부분 업데이트 ────────────────────────

export interface CodeDiff {
  type: "add-method" | "remove-method" | "update-annotation" | "full-replace";
  content: string;
  targetMethod?: string;
}

/**
 * 두 버전의 클래스 데이터를 비교하여 변경 내용 반환
 * 추후 완전한 AST Diff 엔진으로 교체 예정
 */
export function computeDiff(
  oldNode: FlowNodeData,
  newNode: FlowNodeData
): CodeDiff[] {
  const diffs: CodeDiff[] = [];

  // 추가된 메서드
  const oldMethodNames = new Set(oldNode.methods.map((m) => m.name));
  const newMethodNames = new Set(newNode.methods.map((m) => m.name));

  for (const method of newNode.methods) {
    if (!oldMethodNames.has(method.name)) {
      diffs.push({
        type: "add-method",
        content: generateJavaMethod(method, newNode.nodeType),
        targetMethod: method.name,
      });
    }
  }

  // 삭제된 메서드
  for (const method of oldNode.methods) {
    if (!newMethodNames.has(method.name)) {
      diffs.push({
        type: "remove-method",
        content: "",
        targetMethod: method.name,
      });
    }
  }

  return diffs;
}
