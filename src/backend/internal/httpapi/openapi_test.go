package httpapi

import (
	"encoding/json"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"testing"
)

const openAPIPath = "../../../../docs/api/openapi.json"

var routePattern = regexp.MustCompile(`^(GET|POST|PUT|PATCH|DELETE) /api/v1/`)

var httpMethods = []string{"get", "post", "put", "patch", "delete"}

// parsePackageFiles parses every non-test Go file of this package.
func parsePackageFiles(t *testing.T) (*token.FileSet, []*ast.File) {
	t.Helper()
	entries, err := os.ReadDir(".")
	if err != nil {
		t.Fatalf("reading package directory: %v", err)
	}
	fset := token.NewFileSet()
	var files []*ast.File
	for _, entry := range entries {
		name := entry.Name()
		if entry.IsDir() || !strings.HasSuffix(name, ".go") || strings.HasSuffix(name, "_test.go") {
			continue
		}
		file, err := parser.ParseFile(fset, name, nil, parser.SkipObjectResolution)
		if err != nil {
			t.Fatalf("parsing %s: %v", name, err)
		}
		files = append(files, file)
	}
	return fset, files
}

func loadOpenAPI(t *testing.T) map[string]any {
	t.Helper()
	raw, err := os.ReadFile(filepath.FromSlash(openAPIPath))
	if err != nil {
		t.Fatalf("reading %s: %v", openAPIPath, err)
	}
	var document map[string]any
	if err := json.Unmarshal(raw, &document); err != nil {
		t.Fatalf("parsing %s: %v", openAPIPath, err)
	}
	return document
}

// documentedOperations returns "METHOD path" -> operation object.
func documentedOperations(t *testing.T, document map[string]any) map[string]map[string]any {
	t.Helper()
	paths, ok := document["paths"].(map[string]any)
	if !ok {
		t.Fatalf("openapi.json has no paths object")
	}
	operations := map[string]map[string]any{}
	for path, item := range paths {
		pathItem, ok := item.(map[string]any)
		if !ok {
			t.Fatalf("path %s is not an object", path)
		}
		for _, method := range httpMethods {
			if operation, ok := pathItem[method].(map[string]any); ok {
				operations[strings.ToUpper(method)+" "+path] = operation
			}
		}
	}
	return operations
}

func stringLiteral(expr ast.Expr) (string, bool) {
	literal, ok := expr.(*ast.BasicLit)
	if !ok || literal.Kind != token.STRING {
		return "", false
	}
	value, err := strconv.Unquote(literal.Value)
	return value, err == nil
}

// registeredRoutes maps every "METHOD /api/v1/..." string literal to the handler
// method it is registered with ("" when no handler method could be identified).
func registeredRoutes(files []*ast.File) map[string]string {
	routes := map[string]string{}
	for _, file := range files {
		ast.Inspect(file, func(node ast.Node) bool {
			if literal, ok := node.(*ast.BasicLit); ok {
				if value, ok := stringLiteral(literal); ok && routePattern.MatchString(value) {
					if _, seen := routes[value]; !seen {
						routes[value] = ""
					}
				}
			}
			call, ok := node.(*ast.CallExpr)
			if !ok || len(call.Args) != 2 {
				return true
			}
			selector, ok := call.Fun.(*ast.SelectorExpr)
			if !ok || (selector.Sel.Name != "Handle" && selector.Sel.Name != "HandleFunc") {
				return true
			}
			pattern, ok := stringLiteral(call.Args[0])
			if !ok || !routePattern.MatchString(pattern) {
				return true
			}
			ast.Inspect(call.Args[1], func(inner ast.Node) bool {
				method, ok := inner.(*ast.SelectorExpr)
				if !ok {
					return true
				}
				if receiver, ok := method.X.(*ast.Ident); ok && receiver.Name == "routes" && method.Sel.Name != "auth" && method.Sel.Name != "optionalAuth" {
					routes[pattern] = method.Sel.Name
				}
				return true
			})
			return true
		})
	}
	return routes
}

func TestOpenAPIMatchesRegisteredRoutes(t *testing.T) {
	_, files := parsePackageFiles(t)
	registered := registeredRoutes(files)
	documented := documentedOperations(t, loadOpenAPI(t))

	var missingFromContract, missingFromCode, wrongOperationID []string
	for route, handler := range registered {
		operation, ok := documented[route]
		if !ok {
			missingFromContract = append(missingFromContract, route)
			continue
		}
		if handler == "" {
			wrongOperationID = append(wrongOperationID, route+": no handler method found in the registration")
		} else if operation["operationId"] != handler {
			wrongOperationID = append(wrongOperationID, fmt.Sprintf("%s: operationId %v, handler %s", route, operation["operationId"], handler))
		}
	}
	for route := range documented {
		if _, ok := registered[route]; !ok {
			missingFromCode = append(missingFromCode, route)
		}
	}
	sort.Strings(missingFromContract)
	sort.Strings(missingFromCode)
	sort.Strings(wrongOperationID)
	if len(registered) == 0 {
		t.Fatalf("no /api/v1 routes found in the package; the AST scan is broken")
	}
	if len(missingFromContract) > 0 {
		t.Errorf("registered in Go but missing from docs/api/openapi.json:\n  %s", strings.Join(missingFromContract, "\n  "))
	}
	if len(missingFromCode) > 0 {
		t.Errorf("documented in docs/api/openapi.json but not registered in Go:\n  %s", strings.Join(missingFromCode, "\n  "))
	}
	if len(wrongOperationID) > 0 {
		t.Errorf("operationId must equal the Go handler method name:\n  %s", strings.Join(wrongOperationID, "\n  "))
	}
}

func TestOpenAPIOperationsAreComplete(t *testing.T) {
	operations := documentedOperations(t, loadOpenAPI(t))
	if len(operations) == 0 {
		t.Fatalf("docs/api/openapi.json documents no operations")
	}
	seen := map[string]string{}
	keys := make([]string, 0, len(operations))
	for key := range operations {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	for _, key := range keys {
		operation := operations[key]
		id, _ := operation["operationId"].(string)
		if id == "" {
			t.Errorf("%s: operationId is missing", key)
		} else if other, dup := seen[id]; dup {
			t.Errorf("%s: operationId %q is already used by %s", key, id, other)
		} else {
			seen[id] = key
		}
		responses, _ := operation["responses"].(map[string]any)
		has2xx := false
		for status := range responses {
			if len(status) == 3 && status[0] == '2' {
				has2xx = true
			}
		}
		if !has2xx {
			t.Errorf("%s: no 2xx response", key)
		}
		fallback, ok := responses["default"].(map[string]any)
		if !ok {
			t.Errorf("%s: no default response", key)
			continue
		}
		if ref := nestedString(fallback, "content", "application/json", "schema", "$ref"); ref != "#/components/schemas/ErrorBody" {
			t.Errorf("%s: default response must reference #/components/schemas/ErrorBody, got %q", key, ref)
		}
	}
}

func nestedString(node map[string]any, path ...string) string {
	var current any = node
	for _, key := range path {
		object, ok := current.(map[string]any)
		if !ok {
			return ""
		}
		current = object[key]
	}
	value, _ := current.(string)
	return value
}

// errorCodes collects every error code the package can emit, from the Go AST:
// string literals passed at the `code` parameter of WriteError, and string
// literals assigned to `code` inside writeDomainError. Anything it cannot
// resolve statically is returned as a problem with its source position.
func errorCodes(fset *token.FileSet, files []*ast.File) (codes map[string]string, problems []string) {
	codes = map[string]string{}
	constants := map[string]string{}
	codeIndex := -1
	for _, file := range files {
		ast.Inspect(file, func(node ast.Node) bool {
			switch typed := node.(type) {
			case *ast.GenDecl:
				if typed.Tok == token.CONST {
					for _, spec := range typed.Specs {
						value := spec.(*ast.ValueSpec)
						for i, name := range value.Names {
							if i < len(value.Values) {
								if literal, ok := stringLiteral(value.Values[i]); ok {
									constants[name.Name] = literal
								}
							}
						}
					}
				}
			case *ast.FuncDecl:
				if typed.Name.Name == "WriteError" && typed.Recv == nil {
					index := 0
					for _, field := range typed.Type.Params.List {
						for _, name := range field.Names {
							if name.Name == "code" {
								codeIndex = index
							}
							index++
						}
					}
				}
			}
			return true
		})
	}
	if codeIndex < 0 {
		return codes, []string{"WriteError declaration with a `code` parameter not found"}
	}
	for _, file := range files {
		for _, declaration := range file.Decls {
			function, ok := declaration.(*ast.FuncDecl)
			if !ok || function.Body == nil {
				continue
			}
			inDomainError := function.Name.Name == "writeDomainError"
			ast.Inspect(function.Body, func(node ast.Node) bool {
				switch typed := node.(type) {
				case *ast.CallExpr:
					if !isWriteErrorCall(typed) {
						return true
					}
					if len(typed.Args) <= codeIndex {
						problems = append(problems, fset.Position(typed.Pos()).String()+": WriteError call without a code argument")
						return true
					}
					argument := typed.Args[codeIndex]
					if literal, ok := stringLiteral(argument); ok {
						codes[literal] = fset.Position(argument.Pos()).String()
						return true
					}
					if name, ok := argument.(*ast.Ident); ok {
						if inDomainError && name.Name == "code" {
							return true // collected from the assignments below
						}
						if literal, ok := constants[name.Name]; ok {
							codes[literal] = fset.Position(argument.Pos()).String()
							return true
						}
					}
					problems = append(problems, fset.Position(argument.Pos()).String()+": error code is not a string literal or a known constant")
				case *ast.AssignStmt:
					if !inDomainError {
						return true
					}
					for i, left := range typed.Lhs {
						name, ok := left.(*ast.Ident)
						if !ok || name.Name != "code" || len(typed.Lhs) != len(typed.Rhs) {
							continue
						}
						if literal, ok := stringLiteral(typed.Rhs[i]); ok {
							codes[literal] = fset.Position(typed.Rhs[i].Pos()).String()
						} else if ident, ok := typed.Rhs[i].(*ast.Ident); ok && constants[ident.Name] != "" {
							codes[constants[ident.Name]] = fset.Position(typed.Rhs[i].Pos()).String()
						} else {
							problems = append(problems, fset.Position(typed.Rhs[i].Pos()).String()+": code assigned in writeDomainError is not a string literal or a known constant")
						}
					}
				}
				return true
			})
		}
	}
	return codes, problems
}

func isWriteErrorCall(call *ast.CallExpr) bool {
	switch function := call.Fun.(type) {
	case *ast.Ident:
		return function.Name == "WriteError"
	case *ast.SelectorExpr:
		return function.Sel.Name == "WriteError"
	}
	return false
}

func TestOpenAPIListsEveryErrorCode(t *testing.T) {
	fset, files := parsePackageFiles(t)
	emitted, problems := errorCodes(fset, files)
	for _, problem := range problems {
		t.Errorf("cannot resolve error code statically: %s", problem)
	}
	if len(emitted) == 0 {
		t.Fatalf("no error codes found; the AST scan is broken")
	}
	document := loadOpenAPI(t)
	components, _ := document["components"].(map[string]any)
	schemas, _ := components["schemas"].(map[string]any)
	errorBody, _ := schemas["ErrorBody"].(map[string]any)
	properties, _ := errorBody["properties"].(map[string]any)
	errorObject, _ := properties["error"].(map[string]any)
	errorProperties, _ := errorObject["properties"].(map[string]any)
	codeSchema, _ := errorProperties["code"].(map[string]any)
	enum, _ := codeSchema["enum"].([]any)
	if len(enum) == 0 {
		t.Fatalf("ErrorBody.error.code has no enum")
	}
	documented := map[string]bool{}
	for _, value := range enum {
		code, _ := value.(string)
		documented[code] = true
		if !regexp.MustCompile(`^[a-z][a-z0-9]*(_[a-z0-9]+)*$`).MatchString(code) {
			t.Errorf("enum entry %q is not lowercase snake_case", code)
		}
	}
	var missing, stale []string
	for code, position := range emitted {
		if !documented[code] {
			missing = append(missing, fmt.Sprintf("%s (emitted at %s)", code, position))
		}
	}
	for code := range documented {
		if _, ok := emitted[code]; !ok {
			stale = append(stale, code)
		}
	}
	sort.Strings(missing)
	sort.Strings(stale)
	if len(missing) > 0 {
		t.Errorf("error codes emitted by the code but missing from the ErrorBody enum:\n  %s", strings.Join(missing, "\n  "))
	}
	if len(stale) > 0 {
		t.Errorf("ErrorBody enum entries that no code emits:\n  %s", strings.Join(stale, "\n  "))
	}
}

func TestOpenAPIRefsResolve(t *testing.T) {
	document := loadOpenAPI(t)
	var walk func(path string, node any)
	count := 0
	walk = func(path string, node any) {
		switch typed := node.(type) {
		case map[string]any:
			if ref, ok := typed["$ref"]; ok {
				count++
				text, isString := ref.(string)
				switch {
				case !isString:
					t.Errorf("%s: $ref is not a string", path)
				case !strings.HasPrefix(text, "#/components/"):
					t.Errorf("%s: $ref %q must start with #/components/", path, text)
				case !resolvePointer(document, text):
					t.Errorf("%s: $ref %q does not resolve to an existing node", path, text)
				}
			}
			for key, value := range typed {
				walk(path+"/"+key, value)
			}
		case []any:
			for i, value := range typed {
				walk(fmt.Sprintf("%s/%d", path, i), value)
			}
		}
	}
	walk("#", document)
	if count == 0 {
		t.Errorf("document contains no $ref at all")
	}
}

func resolvePointer(document map[string]any, ref string) bool {
	var current any = document
	for _, part := range strings.Split(strings.TrimPrefix(ref, "#/"), "/") {
		part = strings.ReplaceAll(strings.ReplaceAll(part, "~1", "/"), "~0", "~")
		object, ok := current.(map[string]any)
		if !ok {
			return false
		}
		current, ok = object[part]
		if !ok {
			return false
		}
	}
	return true
}
