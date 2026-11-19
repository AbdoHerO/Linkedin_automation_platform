// auto-link (LinkedIn AI Automation Assistant): build and deploy on the CloudForge VPS.
// Jenkins runs on the Docker host, so there is no registry: images are built and started locally.
// .env.production comes from the CloudForge credential (CLOUDFORGE_ENV_CREDENTIAL_ID) and is
// deleted after every build. Full guide: docs/DEPLOYMENT.md (Self-hosted VPS).
pipeline {
    agent any

    options {
        disableConcurrentBuilds()
        timeout(time: 45, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '15'))
    }

    parameters {
        choice(
            name: 'DEPLOY_MODE',
            choices: ['deploy', 'rebuild-no-cache', 'restart', 'rollback'],
            description: '''What this run does. Data is never deleted by any mode.

deploy            Build this commit, back up the database, apply pending Prisma migrations, replace the containers.
rebuild-no-cache  Same as deploy, rebuilding every image layer (base image or dependency changes).
restart           No build, no migration: recreate the containers from the current image (after an environment change).
rollback          No build, no migration: start a previous image (ROLLBACK_TAG). Migrations are forward-only.'''
        )
        string(
            name: 'ROLLBACK_TAG',
            defaultValue: '',
            description: 'rollback only: an image tag still on the VPS, e.g. b3 (docker image ls auto-link-app).'
        )
        booleanParam(
            name: 'BACKUP_DB',
            defaultValue: true,
            description: 'deploy modes: pg_dump the database before migrating. Dumps stay on the VPS (/var/lib/jenkins/backups/auto-link, last 10).'
        )
        string(
            name: 'CLOUDFORGE_ENV_CREDENTIAL_ID',
            defaultValue: params.CLOUDFORGE_ENV_CREDENTIAL_ID ?: '',
            description: 'Managed by CloudForge.'
        )
        string(
            name: 'HOST_PORT',
            defaultValue: '8110',
            description: 'Managed by CloudForge: the 127.0.0.1 port Nginx proxies auto-link.abdocloud.com to.'
        )
    }

    environment {
        COMPOSE_PROJECT_NAME = 'auto-link'
        HOST_PORT = "${params.HOST_PORT ?: '8110'}"
        DEPLOY_MODE = "${params.DEPLOY_MODE ?: 'deploy'}"
        BACKUP_DIR = '/var/lib/jenkins/backups/auto-link'
    }

    stages {
        stage('Prepare') {
            steps {
                script {
                    if (!params.CLOUDFORGE_ENV_CREDENTIAL_ID) {
                        error('CLOUDFORGE_ENV_CREDENTIAL_ID is empty: run this pipeline once from CloudForge.')
                    }
                    if (env.DEPLOY_MODE == 'rollback') {
                        if (!(params.ROLLBACK_TAG ==~ /b[0-9]+/)) {
                            error('rollback needs ROLLBACK_TAG like b3.')
                        }
                        env.IMAGE_TAG = params.ROLLBACK_TAG
                    } else if (env.DEPLOY_MODE == 'restart') {
                        env.IMAGE_TAG = 'current'
                    } else {
                        env.IMAGE_TAG = "b${env.BUILD_NUMBER}"
                    }
                    env.IS_BUILD = (env.DEPLOY_MODE in ['deploy', 'rebuild-no-cache']) ? 'true' : 'false'
                }
                withCredentials([string(credentialsId: params.CLOUDFORGE_ENV_CREDENTIAL_ID, variable: 'CLOUDFORGE_ENV_B64')]) {
                    sh '''#!/bin/bash
                        set -euo pipefail
                        umask 077
                        printf '%s' "$CLOUDFORGE_ENV_B64" | base64 --decode > .env.production
                        # Names only, never values.
                        missing=()
                        for name in DATABASE_URL APP_URL AUTH_SECRET APP_ENCRYPTION_KEY CRON_SECRET; do
                            grep -Eq "^${name}=.+" .env.production || missing+=("$name")
                        done
                        if [ ${#missing[@]} -gt 0 ]; then
                            echo "Missing in the CloudForge environment file: ${missing[*]}" >&2
                            exit 1
                        fi
                    '''
                }
                sh '''#!/bin/bash
                    set -euo pipefail
                    echo "Mode: $DEPLOY_MODE  image tag: $IMAGE_TAG  host port: $HOST_PORT"
                    if [ "$IS_BUILD" = false ]; then
                        docker image inspect "auto-link-app:$IMAGE_TAG" > /dev/null \
                            || { echo "Image auto-link-app:$IMAGE_TAG is not on this VPS." >&2; exit 1; }
                    fi
                '''
            }
        }

        stage('Build') {
            when { environment name: 'IS_BUILD', value: 'true' }
            steps {
                sh '''#!/bin/bash
                    set -euo pipefail
                    flags=()
                    [ "$DEPLOY_MODE" = rebuild-no-cache ] && flags+=(--no-cache --pull)
                    docker compose --env-file .env.production --profile tools build "${flags[@]}" autolink-web autolink-migrate
                '''
            }
        }

        stage('Backup database') {
            when {
                allOf {
                    environment name: 'IS_BUILD', value: 'true'
                    expression { params.BACKUP_DB != false }
                }
            }
            steps {
                sh '''#!/bin/bash
                    set -euo pipefail
                    install -d -m 700 "$BACKUP_DIR"
                    # pg_dump must match the server's major version: use the database container's own image.
                    pg_image=$(docker inspect --format '{{.Config.Image}}' postgres-global 2>/dev/null || echo postgres:16-alpine)
                    file="$BACKUP_DIR/autolink-$(date -u +%Y%m%dT%H%M%SZ)-b${BUILD_NUMBER}.dump"
                    (umask 077; docker run --rm --network backend.prod --env-file .env.production "$pg_image" \
                        sh -c 'pg_dump --format=custom --no-owner "$DATABASE_URL"' > "$file")
                    echo "Backup: $file ($(du -h "$file" | cut -f1))"
                    ls -1t "$BACKUP_DIR"/autolink-*.dump | tail -n +11 | xargs -r rm -f --
                '''
            }
        }

        stage('Migrate') {
            when { environment name: 'IS_BUILD', value: 'true' }
            steps {
                sh 'docker compose --env-file .env.production run --rm autolink-migrate'
            }
        }

        stage('Deploy') {
            steps {
                sh '''#!/bin/bash
                    set -euo pipefail
                    docker compose --env-file .env.production up -d --no-build --wait --wait-timeout 240 --remove-orphans \
                        autolink-web autolink-scheduler
                    # "current" is what a later restart redeploys.
                    [ "$IMAGE_TAG" = current ] || docker tag "auto-link-app:$IMAGE_TAG" auto-link-app:current
                '''
            }
        }

        stage('Smoke test') {
            steps {
                sh '''#!/bin/bash
                    set -euo pipefail
                    for i in $(seq 1 10); do
                        if body=$(curl -fsS --max-time 10 "http://127.0.0.1:${HOST_PORT}/api/health"); then
                            echo "$body"
                            exit 0
                        fi
                        sleep 3
                    done
                    echo "Health check failed on 127.0.0.1:${HOST_PORT}" >&2
                    exit 1
                '''
            }
        }
    }

    post {
        failure {
            sh 'docker logs auto-link-web --tail 120 || true'
            sh 'docker logs auto-link-scheduler --tail 40 || true'
        }
        always {
            // Keep the 5 newest numbered images of each kind; "current" is never removed.
            sh '''#!/bin/bash
                for repo in auto-link-app auto-link-migrate; do
                    docker image ls "$repo" --format '{{.Tag}}' | grep -E '^b[0-9]+$' | sort -t b -k2 -n -r | tail -n +6 \
                        | while read -r tag; do docker image rm "$repo:$tag" > /dev/null 2>&1 || true; done
                done
                docker image prune -f > /dev/null || true
            '''
        }
        cleanup {
            sh 'rm -f .env.production'
        }
    }
}
