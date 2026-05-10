{{/* Common helpers */}}

{{- define "weatherlyx.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "weatherlyx.fullname" -}}
{{- printf "%s-%s" .Release.Name (include "weatherlyx.name" .) | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "weatherlyx.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 }}
app.kubernetes.io/name: {{ include "weatherlyx.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{- define "weatherlyx.selectorLabels" -}}
app.kubernetes.io/name: {{ include "weatherlyx.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{/* `weatherlyx.image` accepts an image+component dict and returns ghcr.io/owner/<image>:<tag>. */}}
{{- define "weatherlyx.image" -}}
{{- $tag := default .root.Chart.AppVersion .root.Values.global.imageTag -}}
{{- printf "%s/%s/%s:%s" .root.Values.global.imageRegistry .root.Values.global.imageRepository .image $tag -}}
{{- end -}}
