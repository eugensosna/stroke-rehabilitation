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
//       * 'ansible-ssh-key'      SSH private key for the target host (secret file)
//       * 'ansible-inventory'    Ansible inventory.ini (secret file)
//       * 'env_stroke_dev'      production .env file (secret file, optional)
//
// Deploy runs automatically on main, release and release/* branches.
// Untick DEPLOY (Build with Parameters) to skip it for a single build.

pipeline {
    agent any

    parameters {
        booleanParam(name: 'DEPLOY', defaultValue: true,
            description: 'Deploy to the target host after tests pass (main and release branches only).')
        string(name: 'IMAGE_VERSION', defaultValue: '',
            description: 'Explicit image tag for deployment. Leave empty to derive from Git.')
        string(name: 'TARGET_HOSTS', defaultValue: 'backend',
            description: 'Ansible host group to deploy to.')
    }

    options {
        timestamps()
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    environment {
        // Ansible SSH key credential id (configure in Jenkins)
        ANSIBLE_SSH_KEY_ID = 'deploy_ssh_key'
        // Ansible inventory credential id (secret file with inventory.ini content)
        ANSIBLE_INVENTORY_ID = 'ansible-inventory'
        // Production env file credential id (optional; used for container config)
        STROKE_ENV_CREDENTIAL_ID = 'env_stroke_dev'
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
                        // Assets come from the Build stage; skipping the frontend tasks keeps this
                        // stage off frontend/node_modules, which 'npm ci' recreates in parallel.
                        sh './gradlew --no-daemon :backend:test -x npmInstallFrontend -x buildFrontend -x copyFrontendToBackend'
                    }
                }
                stage('Frontend tests') {
                    steps {
                        dir('frontend') {
                            sh 'npm ci --no-audit --no-fund'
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
                        keyFileVariable: 'SSH_KEY', usernameVariable: 'SSH_USER'),
                    file(credentialsId: env.ANSIBLE_INVENTORY_ID,
                        variable: 'ANSIBLE_INVENTORY_FILE'),
                    file(credentialsId: env.STROKE_ENV_CREDENTIAL_ID,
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
                            ansible-galaxy install -r requirements-ansible.yml
                            ansible-playbook -i inventory.ini playbooks/deploy.yml \
                                -e target_hosts="$TARGET_HOSTS" \
                                ${IMAGE_VERSION:+-e deploy_image_version="$IMAGE_VERSION"}
                        '''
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
