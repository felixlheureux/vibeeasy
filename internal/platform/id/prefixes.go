package id

// Canonical platform resource prefixes defined in AGENTS.md and Task 02
const (
	PrefixUser        = "usr_"
	PrefixAgent       = "agt_"
	PrefixSystem      = "sys_"
	PrefixWorkspace   = "wsp_"
	PrefixApp         = "app_"
	PrefixEnvironment = "env_"
	PrefixSource      = "src_"
	PrefixRevision    = "rev_"
	PrefixPreview     = "prv_"
	PrefixBuild       = "bld_"
	PrefixArtifact    = "art_"
	PrefixDeployment  = "dep_"
	PrefixOperation   = "op_"
	PrefixDomain      = "dom_"
	PrefixSecret      = "sec_"
	PrefixEvent       = "evt_"
	PrefixJob         = "job_"
	PrefixRequest     = "req_"
	PrefixRepository  = "repo_"
)

var validPrefixes = map[string]struct{}{
	PrefixUser:        {},
	PrefixAgent:       {},
	PrefixSystem:      {},
	PrefixWorkspace:   {},
	PrefixApp:         {},
	PrefixEnvironment: {},
	PrefixSource:      {},
	PrefixRevision:    {},
	PrefixPreview:     {},
	PrefixBuild:       {},
	PrefixArtifact:    {},
	PrefixDeployment:  {},
	PrefixOperation:   {},
	PrefixDomain:      {},
	PrefixSecret:      {},
	PrefixEvent:       {},
	PrefixJob:         {},
	PrefixRequest:     {},
	PrefixRepository:  {},
}

// IsValidPrefix checks if the given prefix is registered in the platform registry.
func IsValidPrefix(prefix string) bool {
	_, ok := validPrefixes[prefix]
	return ok
}
