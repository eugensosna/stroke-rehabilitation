// Jenkins pipeline for stroke-rehabilitation.
//
// Stages:
//   1. Build      - compile backend + build full-stack jar (frontend + backend)
//   2. Test       - backend JUnit tests + frontend type-check and Vitest tests
//   3. Deploy     - deploy with Ansible (ansible/playbooks/deploy.yml)
//   Publish       - JUnit results (backend + frontend) are published in post.
//
// Requirements on the Jenkins agent:
//   - JDK 25, Node.js 24, Git, Gradle wrapper (bundled), podman, Ansible
//   - Jenkins credentials:
//       * 'deploy-ssh-key'       SSH username with private key for the target hosts
//   - Managed files (Config File Provider plugin):
//       * 'ansible-inventory'    Ansible inventory.ini
//       * 'env_stroke_dev'       dev .env file
//       * 'env_stroke_prod'      production .env file
//
// Deploy runs automatically, the branch selects the environment:
//   main                 -> dev:  host group 'backend',      env_stroke_dev
//   release, release/*   -> prod: host group 'backend_prod', env_stroke_prod
// Untick DEPLOY (Build with Parameters) to skip it for a single build.

pipeline {
    agent any

    parameters {
        booleanParam(name: 'DEPLOY', defaultValue: true,
            description: 'Deploy to the target host after tests pass (main and release branches only).')
        string(name: 'IMAGE_VERSION', defaultValue: '',
            description: 'Explicit image tag for deployment. Leave empty to derive from Git.')
        string(name: 'TARGET_HOSTS', defaultValue: '',
            description: 'Override the Ansible host group. Leave empty to use the group of the branch (main: backend, release: backend_prod).')
    }

    options {
        timestamps()
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    environment {
        // Ansible SSH key credential id (configure in Jenkins)
        ANSIBLE_SSH_KEY_ID = 'deploy-ssh-key'
        // Managed file id of the Ansible inventory.ini (Config File Provider)
        ANSIBLE_INVENTORY_ID = 'ansible-inventory'
        // Target environment: release branches -> prod, all others -> dev
        DEPLOY_ENV = "${(env.BRANCH_NAME ==~ /release(\/.*)?/) ? 'prod' : 'dev'}"
        DEPLOY_HOSTS = "${params.TARGET_HOSTS ?: ((env.BRANCH_NAME ==~ /release(\/.*)?/) ? 'backend_prod' : 'backend')}"
        // Managed file id of the .env (used for container config)
        STROKE_ENV_FILE_ID = "${(env.BRANCH_NAME ==~ /release(\/.*)?/) ? 'env_stroke_prod' : 'env_stroke_dev'}"
        ANSIBLE_HOST_KEY_CHECKING = 'False'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Build') {
            steps {
                sh './gradlew --no-daemon clean buildFullStack -x test'
            }
        }

        stage('Test') {
            parallel {
                stage('Backend tests') {
                    steps {
                        // Assets come from the Build stage, no need to build the frontend again
                        sh './gradlew --no-daemon :backend:test -x npmInstallFrontend -x buildFrontend -x copyFrontendToBackend'
                    }
                }
                stage('Frontend tests') {
                    steps {
                        dir('frontend') {
                            // node_modules comes from the Build stage (npmInstallFrontend)
                            sh 'npm run type-check'
                            sh 'mkdir -p reports && npx vitest run --passWithNoTests --reporter=default --reporter=junit --outputFile.junit=reports/vitest-junit.xml'
                        }
                    }
                }
            }
        }

        stage('Deploy') {
            when {
                allOf {
                    anyOf {
                        branch 'main'
                        branch 'release'
                        branch 'release/*'
                    }
                    expression { params.DEPLOY }
                }
            }
            steps {
                withCredentials([
                    sshUserPrivateKey(credentialsId: env.ANSIBLE_SSH_KEY_ID,
                        keyFileVariable: 'SSH_KEY', usernameVariable: 'SSH_USER')
                ]) {
                    configFileProvider([
                        configFile(fileId: env.ANSIBLE_INVENTORY_ID,
                            variable: 'ANSIBLE_INVENTORY_FILE'),
                        configFile(fileId: env.STROKE_ENV_FILE_ID,
                            variable: 'STROKE_ENV_FILE')
                    ]) {
                        sshagent([env.ANSIBLE_SSH_KEY_ID]) {
                            sh '''#!/bin/bash
                                set -euo pipefail
                                trap 'rm -f "$WORKSPACE/.env.prod" "$WORKSPACE/ansible/inventory.ini"' EXIT
                                cp "$STROKE_ENV_FILE" .env.prod
                                chmod 600 .env.prod
                                mkdir -p ansible
                                cp "$ANSIBLE_INVENTORY_FILE" ansible/inventory.ini
                                chmod 600 ansible/inventory.ini
                                cd ansible
                                # Kept in the agent's home: shared by all branches, and Galaxy is only
                                # contacted when a collection is missing
                                export ANSIBLE_COLLECTIONS_PATH="$HOME/.ansible/collections"
                                for attempt in 1 2 3 4 5; do
                                    if ansible-galaxy collection install -r requirements-ansible.yml; then
                                        break
                                    fi

                                    echo "requirements-ansible.yml failed on attempt $attempt, trying requirements-direct.yml" >&2
                                    if ansible-galaxy collection install -r requirements-direct.yml; then
                                        break
                                    fi

                                    if [ "$attempt" -eq 5 ]; then
                                        echo "Ansible Galaxy unavailable, collections not installed" >&2
                                        exit 1
                                    fi
                                    sleep $((attempt * 15))
                                done
                                echo "Deploying to $DEPLOY_ENV (host group: $DEPLOY_HOSTS)"
                                # ansible-playbook succeeds when no host matches: fail instead
                                hosts="$(ansible "$DEPLOY_HOSTS" -i inventory.ini --list-hosts)"
                                if [[ "$hosts" == *"hosts (0)"* ]]; then
                                    echo "No hosts in Ansible group '$DEPLOY_HOSTS'" >&2
                                    exit 1
                                fi
                                ansible-playbook -i inventory.ini playbooks/deploy.yml \
                                    -e target_hosts="$DEPLOY_HOSTS" \
                                    -e deploy_environment="$DEPLOY_ENV" \
                                    -e deploy_branch="$BRANCH_NAME" \
                                    -e deploy_local_work_dir="$HOME/.cache/ansible-deploy/$DEPLOY_ENV" \
                                    ${IMAGE_VERSION:+-e deploy_image_version="$IMAGE_VERSION"}
                            '''
                        }
                    }
                }
            }
        }
    }

    post {
        always {
            // Publish JUnit XML from backend (JUnit 5) and frontend (Vitest)
            junit allowEmptyResults: true, testResults: [
                'backend/build/test-results/test/TEST-*.xml',
                'frontend/reports/vitest-junit.xml'
            ].join(',')
            archiveArtifacts artifacts: 'backend/build/libs/*.jar', allowEmptyArchive: true
        }
    }
}
